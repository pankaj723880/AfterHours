import express from 'express';
import { Readable } from 'stream';
import cors from 'cors';
import compression from 'compression';
import dotenv from 'dotenv';
import http from 'http';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { Server } from 'socket.io';
import mongoose from 'mongoose';
import axios from 'axios';
import ytSearch from 'yt-search';
import { OAuth2Client } from 'google-auth-library';
import User from './models/User.js';
import CachedSong from './models/CachedSong.js';
import AuditLog from './models/AuditLog.js';
import ApiKey from './models/ApiKeyConfig.js';
import { getEligibleKeys, recordKeySuccess, recordKeyFailure, getYoutubeKeyStatusSummary } from './services/keyResolverService.js';
import { recordQuotaUsage, recordQuotaError } from './services/youtubeQuotaTracker.js';
import { generateToken, verifyToken, authenticateToken, requireAdmin, optionalAuth } from './middleware/auth.js';
import { sendSafeError } from './utils/errorResponder.js';
import { metricsService } from './services/metrics.js';
import adminRoutes from './routes/admin.js';
import cmsRoutes from './routes/cms.js';
import adminCmsRoutes from './routes/adminCms.js';
import offlineRoutes from './routes/offline.js';
import { personalizedFeedService } from './services/personalizedFeedService.js';
import { Ytdl } from '@distube/ytdl-core';
const ytdlInstance = new Ytdl();
import { seedDefaultLicensedTracks } from './services/offlineLicenseService.js';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { cmsService } from './services/cmsService.js';
import { maintenanceMiddleware } from './middleware/maintenance.js';
import { createRateLimiter } from './middleware/rateLimiter.js';
import profileRoutes from './routes/profile.js';
import activityRoutes from './routes/activity.js';
import moodRoutes from './routes/mood.js';
import radioRoutes from './routes/radio.js';
import recommendationRoutes, { handleListeningEvent } from './routes/recommendations.js';
import homeFeedRoutes from './routes/homeFeed.js';
import { listeningEventService } from './services/listeningEventService.js';
import { analyticsService } from './services/analyticsService.js';
import analyticsRoutes from './routes/analytics.js';
import aiMusicRoutes from './routes/aiMusic.js';
import chatRouter from './routes/chat.js';
import { isSingleSong, filterSingleSongs, isMainstreamArtist, isOfficialChannel, isCleanMusicTrack, isValidMusicTrack } from './services/songFilter.js';
import { liveUsersService } from './services/liveUsersService.js';
import learningRoutes from './routes/learningIntelligence.js';
import { learningEngineService } from './services/learningEngineService.js';
import { CORE_CATALOG_TRACKS } from './services/catalogService.js';
import reviewsRoutes from './routes/reviews.js';
import artistRoutes from './routes/artist.js';
import featureFlagsRouter from './routes/featureFlags.js';
import voiceAgentRouter, { handleTranscribeEndpoint } from './routes/voiceAgent.js';
import musicValidationRouter from './routes/musicValidation.js';
import roomsRouter from './routes/rooms.js';
import { collaborativeRoomService } from './services/collaborativeRoomService.js';
import musicValidationService from './services/musicValidationService.js';
import chatBuddyLearningRouter from './routes/chatBuddyLearning.js';
import { chatBuddyLearningService } from './services/chatBuddyLearningService.js';
import { geminiLiveBridge } from './services/geminiLiveBridge.js';
import uiConfigRoutes from './routes/uiConfig.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
const publicAudioDir = path.join(__dirname, 'public', 'audio');
if (!fs.existsSync(publicAudioDir)) {
  fs.mkdirSync(publicAudioDir, { recursive: true });
}

// Prevent unhandled rejections and exceptions from crashing the server
process.on('uncaughtException', (err) => {
  console.error('[CRITICAL] Uncaught Exception:', err.message, err.stack);
  try { fs.appendFileSync(path.join(__dirname, 'server_error.log'), `[uncaughtException] ${err.stack || err.message}\n`); } catch(e){}
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('[CRITICAL] Unhandled Rejection at:', promise, 'reason:', reason);
  try { fs.appendFileSync(path.join(__dirname, 'server_error.log'), `[unhandledRejection] ${reason?.stack || reason}\n`); } catch(e){}
});

process.on('exit', (code) => {
  console.log('[PROCESS EXIT EVENT] code:', code);
  try { fs.appendFileSync(path.join(__dirname, 'server_error.log'), `[exit] code=${code} at ${new Date().toISOString()}\n`); } catch(e){}
});
process.on('SIGINT', () => {
  console.log('[PROCESS SIGNAL] SIGINT');
  try { fs.appendFileSync(path.join(__dirname, 'server_error.log'), `[SIGINT] at ${new Date().toISOString()}\n`); } catch(e){}
});
process.on('SIGTERM', () => {
  console.log('[PROCESS SIGNAL] SIGTERM');
  try { fs.appendFileSync(path.join(__dirname, 'server_error.log'), `[SIGTERM] at ${new Date().toISOString()}\n`); } catch(e){}
});

dotenv.config();
dotenv.config({ path: '../.env' });

const oauthClient = new OAuth2Client();
const app = express();
const server = http.createServer(app);

// Trust proxy for Render reverse proxy so req.protocol accurately reports https
app.set('trust proxy', 1);

// Helper to parse single or comma-separated origins from environment variables
const parseOrigins = (val) => {
  if (!val) return [];
  return val.split(',').map(s => s.trim().replace(/\/+$/, '')).filter(Boolean);
};

// Allowed origins for CORS (Both Old & New Production Vercel domains + Localhost)
const allowedOrigins = [
  'https://after-hours-five-beryl.vercel.app',
  'https://loopra1.vercel.app',
  'https://loopra.vercel.app',
  ...parseOrigins(process.env.CLIENT_URL),
  ...parseOrigins(process.env.FRONTEND_URL),
  ...parseOrigins(process.env.ALLOWED_ORIGINS),
].filter(Boolean);

const isOriginAllowed = (origin) => {
  if (!origin) return true; // Allow curl, same-origin, or non-browser server requests
  const normalizedOrigin = origin.trim().replace(/\/+$/, '');
  if (allowedOrigins.includes(normalizedOrigin)) return true;
  if (/^https:\/\/(after-hours|loopra1?)[a-z0-9-]*\.vercel\.app$/.test(normalizedOrigin)) return true;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(normalizedOrigin)) return true;
  return false;
};

// Universal CORS & Preflight Guard: Guarantees strict CORS headers on EVERY response (including 429 and errors)
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && isOriginAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-Requested-With, X-Session-ID, X-Guest-ID, Accept, Origin'
    );
    res.setHeader(
      'Access-Control-Expose-Headers',
      'Retry-After, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset'
    );
  } else if (origin) {
    const safeOrigin = String(origin).replace(/[\r\n]/g, '').slice(0, 120);
    console.warn(`[CORS] Blocked disallowed origin: ${safeOrigin}`);
    if (req.method === 'OPTIONS') {
      return res.status(403).json({ error: 'Origin not allowed by CORS policy' });
    }
  }
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

// Trust first proxy (Render / Vercel) for accurate req.ip in rate limiting
app.set('trust proxy', 1);

// Express CORS Configuration
// HTTP Compression for fast responses and low bandwidth on Render
app.use(compression({
  threshold: 1024,
  level: 6,
  filter: (req, res) => {
    if (req.headers['x-no-compression']) return false;
    return compression.filter(req, res);
  }
}));

app.use(cors({
  origin: (origin, callback) => {
    if (isOriginAllowed(origin)) {
      callback(null, true);
    } else {
      callback(null, false);
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Session-ID', 'X-Guest-ID', 'Accept', 'Origin'],
  exposedHeaders: ['Retry-After', 'X-RateLimit-Limit', 'X-RateLimit-Remaining', 'X-RateLimit-Reset'],
  optionsSuccessStatus: 204
}));

// Set Cross-Origin-Opener-Policy header to permit Google Sign-In popups and postMessage communication
app.use((req, res, next) => {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});

// Route-level raw body parsing for audio uploads (transcription & streaming)
app.use(['/api/transcribe', '/transcribe', '/api/voice-agent/transcribe'], express.raw({ type: ['multipart/form-data', 'audio/*', 'application/octet-stream'], limit: '25mb' }));
app.post(['/api/transcribe', '/transcribe'], handleTranscribeEndpoint);

// Generous payload limit so sync never throws 413 or truncates
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use('/uploads', express.static(uploadsDir, {
  maxAge: '1h',
  setHeaders: (res, filePath) => {
    res.set('Cache-Control', 'public, max-age=3600, must-revalidate');
  }
}));
app.use('/audio', express.static(publicAudioDir));

// Normalize redundant slashes in URL pathname to prevent 404s from client URL misconfigurations (e.g. //health, //api/...)
app.use((req, res, next) => {
  const normalize = (urlStr) => {
    if (!urlStr) return urlStr;
    const queryIndex = urlStr.indexOf('?');
    const path = queryIndex !== -1 ? urlStr.slice(0, queryIndex) : urlStr;
    const search = queryIndex !== -1 ? urlStr.slice(queryIndex) : '';
    return path.replace(/\/+/g, '/') + search;
  };
  if (req.url && req.url.includes('//')) req.url = normalize(req.url);
  if (req.originalUrl && req.originalUrl.includes('//')) req.originalUrl = normalize(req.originalUrl);
  next();
});

// Live Request Tracking Middleware for Admin Observability
app.use((req, res, next) => {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const end = process.hrtime.bigint();
    const durationMs = Number(end - start) / 1e6;
    const ip = (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown')
      .toString()
      .split(',')[0]
      .trim();
    metricsService.recordRequest({
      method: req.method,
      path: req.originalUrl || req.url,
      status: res.statusCode,
      durationMs,
      ip
    });
  });
  next();
});

// Socket.io Setup with CORS & Transports
const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      if (isOriginAllowed(origin)) {
        callback(null, true);
      } else {
        callback(null, false);
      }
    },
    credentials: true,
    methods: ['GET', 'POST']
  },
  transports: ['websocket', 'polling'],
  allowEIO3: true,
  pingTimeout: 60000,
  pingInterval: 25000,
  connectTimeout: 45000,
});

app.set('io', io);
collaborativeRoomService.setIO(io);

io.engine.on('connection_error', (err) => {
  console.warn('[Socket.io] Engine connection notice:', err.req?.url, err.code, err.message);
});

// Authenticated Socket.io Handshake for Admin Subscriptions
const activeUserSocketMap = new Map(); // socket.id -> userId string
app.set('activeUserSocketMap', activeUserSocketMap);

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token || 
      (socket.handshake.headers?.authorization && socket.handshake.headers.authorization.replace('Bearer ', ''));

    if (token) {
      const decoded = verifyToken(token);
      if (decoded && decoded.userId) {
        if (mongoose.connection.readyState === 1) {
          const user = await User.findById(decoded.userId).select('role status username').lean();
          if (user && user.status === 'active') {
            socket.user = user;
            activeUserSocketMap.set(socket.id, user._id.toString());
            socket.join(`user_${user._id.toString()}`);
            if (user.role === 'admin') {
              socket.join('admin_room');
            }
          }
        }
      }
    }
  } catch (err) {
    // Non-fatal, regular socket continues
  }
  next();
});

// MongoDB Connection Resilience & Fail-Fast settings
mongoose.set('bufferCommands', false);

let isMongoConnected = false;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/afterhours';

mongoose.connect(MONGODB_URI, {
  serverSelectionTimeoutMS: 5000,
  connectTimeoutMS: 10000,
  maxPoolSize: 10,
  minPoolSize: 2,
  socketTimeoutMS: 45000,
})
  .then(() => {
    isMongoConnected = true;
    console.log('[MongoDB] Connected successfully');
    seedDefaultAdmin();
    metricsService.initPersistence();
    cmsService.initDefaults();
    liveUsersService.init({ io, metricsService });
    learningEngineService.init();
  chatBuddyLearningService.loadFromDatabase();
  })
  .catch((err) => {
    isMongoConnected = false;
    console.warn('[MongoDB] Initial connection error (will retry in background):', err.message);
  });

mongoose.connection.on('connected', () => {
  isMongoConnected = true;
  console.log('[MongoDB] Connection established');
  seedDefaultAdmin();
  metricsService.initPersistence();
  cmsService.initDefaults();
  seedDefaultLicensedTracks();
  liveUsersService.init({ io, metricsService });
  learningEngineService.init();
  // Ensure any stale/test rooms like "Devil" are thoroughly purged on startup
  collaborativeRoomService.purgeRoomsByName('devil').catch(err => {
    console.warn('[CollaborativeRoomService] Startup purge error:', err.message);
  });
});

mongoose.connection.on('error', (err) => {
  isMongoConnected = false;
  console.warn('[MongoDB] Connection error:', err.message);
});

mongoose.connection.on('disconnected', () => {
  isMongoConnected = false;
  console.warn('[MongoDB] Disconnected. Waiting for reconnection...');
});

const isDatabaseReady = () => {
  return mongoose.connection.readyState === 1;
};

// Global Maintenance Mode Guard
app.use(maintenanceMiddleware);

// Public Live Users Display Endpoint (never exposes admin config or raw analytics)
app.get(['/api/public/live-users', '/api/live-users'], (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.json(liveUsersService.getPublicDisplayCount());
});

// Authoritative Live Users Configuration Endpoints (Admin only)
app.route(['/api/admin/live-users-config', '/api/live-users-config'])
  .get(authenticateToken, requireAdmin, (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    try {
      const config = liveUsersService.getAdminConfig();
      return res.json(config);
    } catch (err) {
      return sendSafeError(res, 500, 'Failed to retrieve live users configuration', err, 'LiveUsersConfig');
    }
  })
  .post(authenticateToken, requireAdmin, async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    try {
      const { mode, minUsers, maxUsers } = req.body;
      const adminUsername = req.user?.username || 'admin';
      const updated = await liveUsersService.updateConfig({
        mode,
        minUsers,
        maxUsers,
        updatedBy: adminUsername
      });
      return res.json({
        success: true,
        message: `Live Users display set to ${mode === 'real' ? 'Real Live Users' : 'Manual Display Range'}`,
        config: updated
      });
    } catch (err) {
      return sendSafeError(res, 400, 'Invalid live users configuration', err, 'LiveUsersConfigPost');
    }
  })
  .put(authenticateToken, requireAdmin, async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    try {
      const { mode, minUsers, maxUsers } = req.body;
      const adminUsername = req.user?.username || 'admin';
      const updated = await liveUsersService.updateConfig({
        mode,
        minUsers,
        maxUsers,
        updatedBy: adminUsername
      });
      return res.json({
        success: true,
        message: `Live Users display set to ${mode === 'real' ? 'Real Live Users' : 'Manual Display Range'}`,
        config: updated
      });
    } catch (err) {
      return sendSafeError(res, 400, 'Invalid live users configuration', err, 'LiveUsersConfigPut');
    }
  });

// Health check endpoints for Render & API monitors
app.get('/', (req, res) => {
  res.send('AfterHours API is running');
});

// Dedicated liveness endpoint (HTTP 200 process liveness, zero DB overhead, no sensitive data)
app.get(['/api/health/live', '/health/live'], (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.status(200).json({
    status: 'ok',
    liveness: 'alive',
    timestamp: new Date().toISOString()
  });
});

// Dedicated readiness endpoint (HTTP 200 when MongoDB is connected, HTTP 503 if connecting/disconnected)
app.get(['/api/health/ready', '/health/ready'], (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const ready = isDatabaseReady();
  if (!ready) {
    return res.status(503).json({
      status: 'not_ready',
      database: 'disconnected',
      readyState: mongoose.connection.readyState,
      timestamp: new Date().toISOString()
    });
  }
  res.status(200).json({
    status: 'ready',
    database: 'connected',
    readyState: 1,
    uptime: process.uptime(),
    timestamp: new Date().toISOString()
  });
});

// Fast, zero-DB-overhead health check and ping endpoint for Render wake-up and uptime monitoring
app.all(['/ping', '/api/ping', '/health', '/api/health'], (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  if (req.method === 'HEAD') {
    return res.status(200).end();
  }
  const ready = isDatabaseReady();
  const uptime = process.uptime();
  res.status(200).json({
    status: 'alive',
    message: 'Server is alive!',
    uptime,
    timestamp: new Date().toISOString(),
    database: ready ? 'connected' : 'disconnected',
    readyState: mongoose.connection.readyState
  });
});

// Socket.io for Real-time Active Users & Admin Streams
const listeningRooms = new Map();

io.on('connection', (socket) => {
  geminiLiveBridge.registerSocket(socket);
  const sessionId = socket.handshake.auth?.sessionId || 
    socket.handshake.query?.sessionId || 
    socket.handshake.headers?.['x-session-id'];
  const ip = (socket.handshake.headers?.['x-forwarded-for'] || socket.conn?.remoteAddress || 'unknown')
    .toString().split(',')[0].trim();
  const userAgent = socket.handshake.headers?.['user-agent'] || 'unknown';

  metricsService.registerVisitorConnection({
    socketId: socket.id,
    sessionId,
    user: socket.user,
    ip,
    userAgent
  });

  const snapshot = metricsService.getSnapshot();

  // Send current live display count to connecting client
  socket.emit('active_users', liveUsersService.getPublicDisplayCount().count);

  // If in Real Live Users mode, broadcast newly updated real presence count
  if (liveUsersService.mode === 'real') {
    liveUsersService.broadcastDisplayCount();
  }

  // If newly connected socket is admin, send immediate snapshot & live users config
  if (socket.user && socket.user.role === 'admin') {
    socket.emit('admin_live_metrics', snapshot);
    socket.emit('admin_live_users_config', liveUsersService.getAdminConfig());
  }

  // Handle client authentication event (e.g. login or token resolution)
  socket.on('authenticate', async (data) => {
    try {
      const authToken = data?.token || socket.handshake.auth?.token;
      const sid = data?.sessionId || sessionId;
      if (authToken) {
        const decoded = verifyToken(authToken);
        if (decoded && decoded.userId) {
          const userDoc = await User.findById(decoded.userId).select('role status username').lean();
          if (userDoc && userDoc.status === 'active') {
            socket.user = userDoc;
            activeUserSocketMap.set(socket.id, userDoc._id.toString());
            if (userDoc.role === 'admin') {
              socket.join('admin_room');
              socket.emit('admin_live_metrics', metricsService.getSnapshot());
              socket.emit('admin_live_users_config', liveUsersService.getAdminConfig());
            }
            metricsService.registerVisitorConnection({
              socketId: socket.id,
              sessionId: sid,
              user: userDoc,
              ip,
              userAgent
            });
            if (liveUsersService.mode === 'real') {
              liveUsersService.broadcastDisplayCount();
            }
            socket.emit('active_users', liveUsersService.getPublicDisplayCount().count);
          }
        }
      }
    } catch (e) {
      console.warn('[Socket Authenticate Notice]:', e.message);
    }
  });

  // Handle client logout event
  socket.on('user_logout', (data) => {
    try {
      socket.leave('admin_room');
      socket.user = null;
      activeUserSocketMap.delete(socket.id);
      metricsService.handleVisitorLogout(socket.id, data?.sessionId || sessionId);
      if (liveUsersService.mode === 'real') {
        liveUsersService.broadcastDisplayCount();
      }
      socket.emit('active_users', liveUsersService.getPublicDisplayCount().count);
    } catch (e) {
      console.warn('[Socket Logout Notice]:', e.message);
    }
  });

  // Heartbeat event from client
  socket.on('heartbeat', (data) => {
    try {
      const sid = data?.sessionId || sessionId;
      metricsService.registerVisitorConnection({
        socketId: socket.id,
        sessionId: sid,
        user: socket.user,
        ip,
        userAgent
      });
    } catch (e) {}
  });

  // --- Listening Rooms Handlers ---
  socket.on('join_listening_room', async ({ roomId }, callback) => {
    try {
      if (!roomId) {
        if (typeof callback === 'function') callback({ success: false, error: 'Room ID required' });
        socket.emit('listening_room_error', { error: 'Room ID required' });
        return;
      }

      const verifiedUser = socket.user;
      const uid = verifiedUser?._id?.toString?.();
      if (!uid) {
        if (typeof callback === 'function') callback({ success: false, error: 'Login required: You must be signed in to join a room' });
        socket.emit('listening_room_error', { roomId, error: 'Login required: Please sign in' });
        return;
      }

      // Check persistent collaborative room in DB first (strictly deny non-existent/inactive rooms)
      let persistentRoom = null;
      try {
        persistentRoom = await collaborativeRoomService.joinRoom(roomId, verifiedUser);
      } catch (err) {
        console.warn('[join_listening_room collaborativeRoomService error]:', err.message);
      }

      // If room does not exist in DB and is not an active in-memory session, strictly reject
      let room = listeningRooms.get(roomId);
      if (!persistentRoom && !room) {
        if (typeof callback === 'function') callback({ success: false, error: 'Room not found' });
        socket.emit('listening_room_error', { roomId, error: 'Room not found or invalid room code' });
        return;
      }

      const activeRoomId = persistentRoom?.roomId || roomId;
      socket.join(`room_${activeRoomId}`);

      if (!room) {
        room = {
          id: activeRoomId,
          name: persistentRoom?.name || `${verifiedUser?.displayName || verifiedUser?.username || 'Host'}'s Session`,
          hostUsername: persistentRoom?.createdBy?.username || verifiedUser?.username || 'Host',
          currentSong: persistentRoom?.currentSong || null,
          isPlaying: persistentRoom?.isPlaying || false,
          seekTime: persistentRoom?.seekTime || 0,
          queue: [],
          participants: new Map()
        };
        listeningRooms.set(activeRoomId, room);
      }

      // Deduplicate participants map by userId: remove old socket id for same user if reconnecting
      for (const [sId, p] of room.participants.entries()) {
        if (p.userId && String(p.userId) === String(uid)) {
          room.participants.delete(sId);
        }
      }

      room.participants.set(socket.id, {
        socketId: socket.id,
        userId: uid,
        username: verifiedUser?.username || 'Listener',
        displayName: verifiedUser?.displayName || verifiedUser?.username || 'Listener',
        avatar: verifiedUser?.avatarUrl || ''
      });

      const statePayload = {
        id: room.id,
        roomId: room.id,
        name: persistentRoom?.name || room.name,
        code: persistentRoom?.code || '',
        hostUsername: room.hostUsername,
        currentSong: persistentRoom?.currentSong || room.currentSong,
        isPlaying: room.isPlaying,
        seekTime: room.seekTime,
        queue: room.queue,
        playlists: persistentRoom?.playlists || [],
        members: persistentRoom?.members || [],
        participants: Array.from(room.participants.values())
      };

      socket.emit('listening_room_state', statePayload);
      io.to(`room_${activeRoomId}`).emit('listening_room_participants', Array.from(room.participants.values()));
      if (typeof callback === 'function') callback({ success: true, room: persistentRoom || statePayload });
    } catch (e) {
      console.warn('[Listening Room Join Error]:', e.message);
      if (typeof callback === 'function') callback({ success: false, error: e.message });
      socket.emit('listening_room_error', { roomId, error: e.message });
    }
  });

  // Explicit collaborative room socket join/leave
  socket.on('room:join', async ({ roomId }, callback) => {
    try {
      if (!roomId) {
        if (typeof callback === 'function') callback({ success: false, error: 'Room ID required' });
        socket.emit('room:error', { error: 'Room ID required' });
        return;
      }
      const uid = socket.user?._id?.toString?.();
      if (!uid) {
        if (typeof callback === 'function') callback({ success: false, error: 'Login required: You must be signed in to join a room' });
        socket.emit('room:error', { roomId, error: 'Login required: Please sign in' });
        return;
      }
      const persistentRoom = await collaborativeRoomService.joinRoom(roomId, socket.user);
      if (!persistentRoom) {
        if (typeof callback === 'function') callback({ success: false, error: 'Room not found' });
        socket.emit('room:error', { roomId, error: 'Room not found or invalid room code' });
        return;
      }

      const activeRoomId = persistentRoom.roomId;
      socket.join(`room_${activeRoomId}`);

      // Compute live playback snapshot with canonical server position
      const now = Date.now();
      let calculatedPositionSec = persistentRoom.seekTime || 0;
      if (persistentRoom.isPlaying && persistentRoom.playbackState?.anchorServerTimeMs) {
        const elapsedSec = Math.max(0, (now - persistentRoom.playbackState.anchorServerTimeMs) / 1000);
        calculatedPositionSec += elapsedSec * (persistentRoom.playbackState.playbackRate || 1.0);
      } else if (persistentRoom.isPlaying && persistentRoom.playbackUpdatedAt) {
        const elapsedSec = Math.max(0, (now - new Date(persistentRoom.playbackUpdatedAt).getTime()) / 1000);
        calculatedPositionSec += elapsedSec;
      }

      const roomSnapshot = {
        ...persistentRoom,
        calculatedPositionSec,
        serverTimeMs: now,
        playbackState: {
          trackId: persistentRoom.currentSong?.id || persistentRoom.currentSong?.videoId || '',
          isPlaying: Boolean(persistentRoom.isPlaying),
          positionMs: Math.round(calculatedPositionSec * 1000),
          anchorServerTimeMs: now,
          playbackRate: persistentRoom.playbackState?.playbackRate || 1.0
        }
      };

      socket.emit('room:state', roomSnapshot);
      io.to(`room_${activeRoomId}`).emit('room:members:updated', {
        roomId: activeRoomId,
        members: persistentRoom.members
      });
      io.to(`room_${activeRoomId}`).emit('room:activities:updated', {
        roomId: activeRoomId,
        activities: persistentRoom.activities
      });
      if (typeof callback === 'function') callback({ success: true, room: persistentRoom });
    } catch (e) {
      console.warn('[room:join Error]:', e.message);
      if (typeof callback === 'function') callback({ success: false, error: e.message });
      socket.emit('room:error', { roomId, error: e.message });
    }
  });

  socket.on('room:leave', async ({ roomId, user }) => {
    try {
      if (!roomId) return;
      socket.leave(`room_${roomId}`);
      const res = await collaborativeRoomService.leaveRoom(roomId, user);
      if (res && res.room) {
        io.to(`room_${roomId}`).emit('room:members:updated', {
          roomId,
          members: res.members,
          createdBy: res.room.createdBy
        });
        io.to(`room_${roomId}`).emit('room:activities:updated', {
          roomId,
          activities: res.room.activities
        });
        io.to(`room_${roomId}`).emit('room:host:changed', {
          roomId,
          createdBy: res.room.createdBy,
          hostUserId: res.room.createdBy?.userId
        });
        // Notify all sockets that the rooms directory / membership has updated
        io.emit('room:updated', {
          roomId,
          status: res.room.status,
          memberCount: res.members.length,
          createdBy: res.room.createdBy
        });
      }
    } catch (e) {}
  });

  // Re-join Request & Host Approval via Socket
  socket.on('room:join:request', async ({ roomId, user }, callback) => {
    try {
      if (!roomId) return;
      const res = await collaborativeRoomService.requestToJoin(roomId, user);
      if (res && res.room) {
        io.to(`room_${roomId}`).emit('room:join:request', {
          roomId,
          request: res.request,
          joinRequests: res.room.joinRequests
        });
        io.to(`room_${roomId}`).emit('room:activities:updated', {
          roomId,
          activities: res.room.activities
        });
      }
      if (typeof callback === 'function') callback({ success: true, ...res });
    } catch (e) {
      if (typeof callback === 'function') callback({ success: false, error: e.message });
    }
  });

  socket.on('room:join:approve', async ({ roomId, targetUserId, user }, callback) => {
    try {
      if (!roomId || !targetUserId) return;
      const res = await collaborativeRoomService.approveJoinRequest(roomId, targetUserId, user);
      if (res && res.room) {
        io.to(`room_${roomId}`).emit('room:join:approved', {
          roomId,
          userId: res.approvedUserId,
          member: res.member,
          members: res.members,
          joinRequests: res.joinRequests
        });
        io.to(`room_${roomId}`).emit('room:members:updated', {
          roomId,
          members: res.members
        });
        io.to(`room_${roomId}`).emit('room:activities:updated', {
          roomId,
          activities: res.room.activities
        });
        io.emit('room:join:approved', {
          roomId,
          userId: res.approvedUserId,
          room: res.room
        });
      }
      if (typeof callback === 'function') callback({ success: true, ...res });
    } catch (e) {
      if (typeof callback === 'function') callback({ success: false, error: e.message });
    }
  });

  socket.on('room:join:reject', async ({ roomId, targetUserId, user }, callback) => {
    try {
      if (!roomId || !targetUserId) return;
      const res = await collaborativeRoomService.rejectJoinRequest(roomId, targetUserId, user);
      if (res && res.room) {
        io.to(`room_${roomId}`).emit('room:join:rejected', {
          roomId,
          userId: res.rejectedUserId,
          joinRequests: res.joinRequests
        });
        io.emit('room:join:rejected', {
          roomId,
          userId: res.rejectedUserId
        });
      }
      if (typeof callback === 'function') callback({ success: true, ...res });
    } catch (e) {
      if (typeof callback === 'function') callback({ success: false, error: e.message });
    }
  });

  // Room Archive & Delete socket events
  socket.on('room:archive', async ({ roomId, shouldArchive, user }, callback) => {
    try {
      if (!roomId) return;
      const isArchived = shouldArchive !== false;
      const res = await collaborativeRoomService.toggleArchiveRoom(roomId, isArchived, user);
      if (res && res.room) {
        io.to(`room_${roomId}`).emit('room:archived', {
          roomId,
          isArchived: res.isArchived,
          status: res.status,
          archivedAt: res.archivedAt,
          archivedBy: res.archivedBy
        });
        io.to(`room_${roomId}`).emit('room:activities:updated', {
          roomId,
          activities: res.room.activities
        });
        io.emit('room:status:updated', {
          roomId,
          isArchived: res.isArchived,
          status: res.status
        });
      }
      if (typeof callback === 'function') callback({ success: true, ...res });
    } catch (e) {
      if (typeof callback === 'function') callback({ success: false, error: e.message });
    }
  });

  socket.on('room:delete', async ({ roomId, user }, callback) => {
    try {
      if (!roomId) return;
      const res = await collaborativeRoomService.deleteRoomPermanently(roomId, user);
      io.to(`room_${roomId}`).emit('room:deleted', {
        roomId,
        deleted: true
      });
      io.emit('room:deleted', {
        roomId,
        deleted: true
      });
      if (typeof callback === 'function') callback({ success: true, ...res });
    } catch (e) {
      if (typeof callback === 'function') callback({ success: false, error: e.message });
    }
  });

  // Collaborative room playback sync (Upgraded Listen-Along sync with canonical server state)
  socket.on('room:playback:sync', async ({ roomId, currentSong, isPlaying, seekTime, playbackRate = 1.0, user }, callback) => {
    try {
      if (!roomId) return;
      const res = await collaborativeRoomService.syncPlaybackState(roomId, {
        currentSong,
        isPlaying,
        seekTime,
        playbackRate,
        user
      });
      // Also update playback session state for accurate mid-song sync
      if (currentSong) {
        await collaborativeRoomService.startPlaybackSession(roomId, {
          track: currentSong,
          basePositionSec: typeof seekTime === 'number' ? seekTime : 0,
          startedAt: Date.now(),
          isPlaying: isPlaying !== undefined ? Boolean(isPlaying) : true,
          user
        });
      } else {
        await collaborativeRoomService.updatePlaybackSession(roomId, {
          isPlaying,
          seekTime,
          user
        });
      }

      // Broadcast canonical server-timestamped sync to room members
      const serverNow = Date.now();
      socket.to(`room_${roomId}`).emit('room:playback:sync', {
        roomId,
        currentSong: res.currentSong,
        isPlaying: res.isPlaying,
        seekTime: res.seekTime,
        playbackRate: res.playbackState?.playbackRate || playbackRate || 1.0,
        positionMs: res.playbackState?.positionMs || Math.round((res.seekTime || 0) * 1000),
        anchorServerTimeMs: res.playbackState?.anchorServerTimeMs || serverNow,
        timestamp: serverNow,
        sender: user?.displayName || user?.username || 'Host'
      });
      if (typeof callback === 'function') callback({ success: true, ...res });
    } catch (e) {
      if (typeof callback === 'function') callback({ success: false, error: e.message });
    }
  });

  // Room Queue & Permission Handlers
  socket.on('room:permission:update', async ({ roomId, permissionMode, user }, callback) => {
    try {
      if (!roomId || !permissionMode) return;
      const res = await collaborativeRoomService.updatePermissionMode(roomId, permissionMode, user);
      io.to(`room_${roomId}`).emit('room:permission:updated', {
        roomId,
        permissionMode: res.permissionMode
      });
      io.to(`room_${roomId}`).emit('room:activities:updated', {
        roomId,
        activities: res.room.activities
      });
      if (typeof callback === 'function') callback({ success: true, permissionMode: res.permissionMode });
    } catch (e) {
      if (typeof callback === 'function') callback({ success: false, error: e.message });
    }
  });

  socket.on('room:queue:add', async ({ roomId, track, user }, callback) => {
    try {
      if (!roomId || !track) return;
      const res = await collaborativeRoomService.addQueueTrack(roomId, { track, user });
      io.to(`room_${roomId}`).emit('room:queue:updated', {
        roomId,
        queue: res.queue
      });
      io.to(`room_${roomId}`).emit('room:activities:updated', {
        roomId,
        activities: res.room.activities
      });
      if (typeof callback === 'function') callback({ success: true, queueItem: res.queueItem, queue: res.queue });
    } catch (e) {
      if (typeof callback === 'function') callback({ success: false, error: e.message });
    }
  });

  socket.on('room:queue:playNext', async ({ roomId, track, user }, callback) => {
    try {
      if (!roomId || !track) return;
      const res = await collaborativeRoomService.addPlayNextTrack(roomId, { track, user });
      io.to(`room_${roomId}`).emit('room:queue:updated', {
        roomId,
        queue: res.queue
      });
      io.to(`room_${roomId}`).emit('room:activities:updated', {
        roomId,
        activities: res.room.activities
      });
      if (typeof callback === 'function') callback({ success: true, queueItem: res.queueItem, queue: res.queue });
    } catch (e) {
      if (typeof callback === 'function') callback({ success: false, error: e.message });
    }
  });

  socket.on('room:queue:reorder', async ({ roomId, queue, user }, callback) => {
    try {
      if (!roomId || !Array.isArray(queue)) return;
      const res = await collaborativeRoomService.reorderQueue(roomId, queue, user);
      io.to(`room_${roomId}`).emit('room:queue:updated', {
        roomId,
        queue: res.queue
      });
      if (typeof callback === 'function') callback({ success: true, queue: res.queue });
    } catch (e) {
      if (typeof callback === 'function') callback({ success: false, error: e.message });
    }
  });

  socket.on('room:queue:vote', async ({ roomId, queueItemId, user }, callback) => {
    try {
      if (!roomId || !queueItemId) return;
      const res = await collaborativeRoomService.toggleQueueVote(roomId, queueItemId, user);
      io.to(`room_${roomId}`).emit('room:queue:updated', {
        roomId,
        queue: res.queue
      });
      if (typeof callback === 'function') callback({ success: true, ...res });
    } catch (e) {
      if (typeof callback === 'function') callback({ success: false, error: e.message });
    }
  });

  socket.on('room:queue:remove', async ({ roomId, queueItemId, user }, callback) => {
    try {
      if (!roomId || !queueItemId) return;
      const res = await collaborativeRoomService.removeQueueTrack(roomId, queueItemId, user);
      io.to(`room_${roomId}`).emit('room:queue:updated', {
        roomId,
        queue: res.queue
      });
      if (typeof callback === 'function') callback({ success: true, removedId: res.removedId });
    } catch (e) {
      if (typeof callback === 'function') callback({ success: false, error: e.message });
    }
  });

  socket.on('room:queue:popNext', async ({ roomId }, callback) => {
    try {
      if (!roomId) return;
      const res = await collaborativeRoomService.popNextQueueTrack(roomId);
      if (res && res.nextTrack) {
        io.to(`room_${roomId}`).emit('room:queue:updated', {
          roomId,
          queue: res.queue
        });
        io.to(`room_${roomId}`).emit('room:playback:sync', {
          roomId,
          currentSong: res.nextTrack,
          isPlaying: true,
          seekTime: 0,
          playbackRate: 1.0,
          positionMs: 0,
          anchorServerTimeMs: Date.now(),
          timestamp: Date.now(),
          sender: 'Queue Auto-Advance'
        });
        if (typeof callback === 'function') callback({ success: true, nextTrack: res.nextTrack, queue: res.queue });
      } else {
        if (typeof callback === 'function') callback({ success: true, nextTrack: null });
      }
    } catch (e) {
      if (typeof callback === 'function') callback({ success: false, error: e.message });
    }
  });

  // Member Status Sync (e.g. 'Buffering' | 'Ready' | 'Playing')
  socket.on('room:member:status', ({ roomId, userId, status }) => {
    if (!roomId || !userId) return;
    socket.to(`room_${roomId}`).emit('room:member:status', {
      roomId,
      userId,
      status: status || 'Ready'
    });
  });

  // Collaborative room playback: Request to play song together (Ready-Check flow)
  socket.on('room:playback:request', async ({ roomId, requestId, track, initiatorId, initiatorName, user }, callback) => {
    try {
      if (!roomId || !track) {
        if (typeof callback === 'function') callback({ success: false, error: 'Missing room or track' });
        return;
      }
      const actualInitiatorId = initiatorId || user?._id?.toString?.() || user?.userId || socket.id;
      const actualInitiatorName = initiatorName || user?.displayName || user?.username || 'A listener';

      const res = await collaborativeRoomService.createPlaybackRequest(roomId, {
        requestId,
        track,
        initiatorId: actualInitiatorId,
        initiatorName: actualInitiatorName
      });

      // Broadcast to all active members in the room
      io.to(`room_${roomId}`).emit('room:playback:request', {
        roomId,
        request: res.request
      });

      if (typeof callback === 'function') callback({ success: true, request: res.request });
    } catch (e) {
      if (typeof callback === 'function') callback({ success: false, error: e.message });
    }
  });

  // Collaborative room playback: Respond to play request ('okay' / 'decline')
  socket.on('room:playback:respond', async ({ roomId, requestId, userId, response, user }, callback) => {
    try {
      if (!roomId || !requestId) {
        if (typeof callback === 'function') callback({ success: false, error: 'Missing parameters' });
        return;
      }
      const actualUserId = userId || user?._id?.toString?.() || user?.userId || socket.id;
      const res = await collaborativeRoomService.respondPlaybackRequest(roomId, {
        requestId,
        userId: actualUserId,
        response
      });

      if (res && res.request) {
        io.to(`room_${roomId}`).emit('room:playback:response', {
          roomId,
          requestId,
          userId: actualUserId,
          response,
          readyUsers: res.request.readyUsers,
          declinedUsers: res.request.declinedUsers,
          responderName: user?.displayName || user?.username || 'Listener'
        });
      }

      if (typeof callback === 'function') callback({ success: true, request: res.request });
    } catch (e) {
      if (typeof callback === 'function') callback({ success: false, error: e.message });
    }
  });

  // Precise server clock synchronization (NTP-style ping/pong for tight ~30-40ms Listen Together sync)
  socket.on('room:time:ping', ({ clientSendTime }, callback) => {
    const serverReceiveTime = Date.now();
    const serverTransmitTime = Date.now();
    if (typeof callback === 'function') {
      callback({
        clientSendTime,
        serverReceiveTime,
        serverTransmitTime
      });
    } else {
      socket.emit('room:time:pong', {
        clientSendTime,
        serverReceiveTime,
        serverTransmitTime
      });
    }
  });

  // Collaborative room playback: Pre-buffer track before synchronous start
  socket.on('room:playback:prepare', async ({ roomId, requestId, track, basePositionSec, initiatorId, initiatorName, user }, callback) => {
    try {
      if (!roomId || !track) {
        if (typeof callback === 'function') callback({ success: false, error: 'Missing room or track' });
        return;
      }
      const actualInitiatorId = initiatorId || user?._id?.toString?.() || user?.userId || socket.id;
      const actualInitiatorName = initiatorName || user?.displayName || user?.username || 'A listener';

      const res = await collaborativeRoomService.preparePlayback(roomId, {
        requestId,
        track,
        basePositionSec: typeof basePositionSec === 'number' ? basePositionSec : 0,
        initiatorId: actualInitiatorId,
        initiatorName: actualInitiatorName
      });

      // Broadcast prepare command to all synced room members to load/buffer paused
      io.to(`room_${roomId}`).emit('room:playback:prepare', {
        roomId,
        prepareState: res.prepareState,
        serverTime: Date.now()
      });

      if (typeof callback === 'function') callback({ success: true, prepareState: res.prepareState, serverTime: Date.now() });
    } catch (e) {
      if (typeof callback === 'function') callback({ success: false, error: e.message });
    }
  });

  // Collaborative room playback: Client reports track buffered and ready in paused state
  socket.on('room:playback:buffered', async ({ roomId, requestId, userId, user }, callback) => {
    try {
      if (!roomId || !requestId) {
        if (typeof callback === 'function') callback({ success: false, error: 'Missing parameters' });
        return;
      }
      const actualUserId = userId || user?._id?.toString?.() || user?.userId || socket.id;
      const res = await collaborativeRoomService.markPlaybackBuffered(roomId, {
        requestId,
        userId: actualUserId
      });

      io.to(`room_${roomId}`).emit('room:playback:buffered', {
        roomId,
        requestId,
        userId: actualUserId,
        readyUsers: res.prepareState?.readyUsers || [actualUserId]
      });

      if (typeof callback === 'function') callback({ success: true, prepareState: res.prepareState });
    } catch (e) {
      if (typeof callback === 'function') callback({ success: false, error: e.message });
    }
  });

  // Collaborative room playback: Start synchronized playback session
  socket.on('room:playback:start', async ({ roomId, track, basePositionSec, startedAt, startAtServerTime, isPlaying, user }, callback) => {
    try {
      if (!roomId || !track) {
        if (typeof callback === 'function') callback({ success: false, error: 'Missing room or track' });
        return;
      }
      const now = Date.now();
      // If startAtServerTime was provided, use it as the synchronized reference point
      const finalStartedAt = typeof startAtServerTime === 'number' 
        ? startAtServerTime 
        : (typeof startedAt === 'number' ? startedAt : now);
      const finalBasePos = typeof basePositionSec === 'number' ? basePositionSec : 0;
      const finalIsPlaying = isPlaying !== undefined ? Boolean(isPlaying) : true;

      const res = await collaborativeRoomService.startPlaybackSession(roomId, {
        track,
        basePositionSec: finalBasePos,
        startedAt: finalStartedAt,
        isPlaying: finalIsPlaying,
        user
      });

      // Broadcast to the whole room so all ready members sync, and late members know current state
      io.to(`room_${roomId}`).emit('room:playback:start', {
        roomId,
        track: res.playbackSession.track,
        basePositionSec: res.playbackSession.basePositionSec,
        startedAt: res.playbackSession.startedAt,
        startAtServerTime: finalStartedAt,
        isPlaying: res.playbackSession.isPlaying,
        updatedAt: res.playbackSession.updatedAt,
        serverNow: Date.now(),
        sender: user?.displayName || user?.username || 'Member'
      });

      if (typeof callback === 'function') callback({ success: true, playbackSession: res.playbackSession, serverNow: Date.now() });
    } catch (e) {
      if (typeof callback === 'function') callback({ success: false, error: e.message });
    }
  });

  // Collaborative room playback: Query current live playback state (for Late Acceptors & new joiners)
  socket.on('room:playback:getState', async ({ roomId }, callback) => {
    try {
      if (!roomId) {
        if (typeof callback === 'function') callback({ success: false, error: 'Missing roomId' });
        return;
      }
      const state = await collaborativeRoomService.getCurrentPlaybackState(roomId);
      if (typeof callback === 'function') callback({ success: true, state });
    } catch (e) {
      if (typeof callback === 'function') callback({ success: false, error: e.message });
    }
  });

  // Collaborative room song upvoting
  socket.on('room:playlist:vote', async ({ roomId, playlistId, songId, userId }, callback) => {
    try {
      if (!roomId || !playlistId || !songId) {
        if (typeof callback === 'function') callback({ success: false, error: 'Missing parameters' });
        return;
      }
      const actualUserId = userId || socket.id;
      const res = await collaborativeRoomService.toggleSongVote(roomId, playlistId, songId, actualUserId);
      io.to(`room_${roomId}`).emit('room:playlist:updated', {
        roomId,
        playlists: res.room.playlists,
        type: 'song_voted',
        playlistId,
        songId,
        votes: res.votes,
        voteCount: res.voteCount
      });
      if (typeof callback === 'function') callback({ success: true, ...res });
    } catch (err) {
      if (typeof callback === 'function') callback({ success: false, error: err.message });
    }
  });

  // Live emoji quick reactions (ephemeral floating emojis & activity feed)
  const handleIncomingReaction = async ({ roomId, emoji, user, senderName, role, timestamp }, callback) => {
    try {
      if (!roomId || !emoji) return;
      const finalSenderName = senderName || user?.displayName || user?.username || 'Listener';
      const finalRole = role || (user?.role ? user.role.toUpperCase() : 'LISTENER');
      const finalTimestamp = timestamp ? new Date(timestamp) : new Date();
      const reactId = `react_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

      const reactionPayload = {
        roomId,
        emoji,
        senderName: finalSenderName,
        role: finalRole,
        user: {
          userId: user?._id?.toString?.() || user?.userId || 'guest',
          displayName: finalSenderName,
          username: user?.username || finalSenderName,
          role: finalRole,
          avatar: user?.avatarUrl || ''
        },
        timestamp: finalTimestamp,
        id: reactId
      };

      // 1. Broadcast real-time floating reaction event to all connected room members
      io.to(`room_${roomId}`).emit('room:reaction', reactionPayload);

      // 2. Persist reaction event into the room's live activity feed and broadcast update
      const rec = await collaborativeRoomService.recordReaction(roomId, {
        emoji,
        user: reactionPayload.user,
        role: finalRole
      });
      if (rec && rec.activities) {
        io.to(`room_${roomId}`).emit('room:activities:updated', {
          roomId,
          activities: rec.activities
        });
      }

      if (typeof callback === 'function') callback({ success: true, reaction: reactionPayload });
    } catch (e) {
      if (typeof callback === 'function') callback({ success: false, error: e.message });
    }
  };

  socket.on('room:reaction', handleIncomingReaction);
  socket.on('room:react', handleIncomingReaction);

  // Live mini chat messages
  socket.on('room:chat:send', async ({ roomId, text, user, clientId, messageId }, callback) => {
    try {
      if (!roomId || !text) {
        if (typeof callback === 'function') callback({ success: false, error: 'Missing text or roomId' });
        return;
      }
      const res = await collaborativeRoomService.addChatMessage(roomId, { text, user, clientId, messageId });
      io.to(`room_${roomId}`).emit('room:chat:message', {
        roomId,
        message: res.message
      });
      if (typeof callback === 'function') callback({ success: true, message: res.message });
    } catch (err) {
      if (typeof callback === 'function') callback({ success: false, error: err.message });
    }
  });

  // Room member role updates & kick
  socket.on('room:member:role', async ({ roomId, targetUserId, role, user }, callback) => {
    try {
      if (!roomId || !targetUserId || !role) return;
      const res = await collaborativeRoomService.updateMemberRole(roomId, targetUserId, role, user);
      io.to(`room_${roomId}`).emit('room:members:updated', {
        roomId,
        members: res.members
      });
      io.to(`room_${roomId}`).emit('room:activities:updated', {
        roomId,
        activities: res.room.activities
      });
      if (typeof callback === 'function') callback({ success: true, member: res.member, members: res.members });
    } catch (err) {
      if (typeof callback === 'function') callback({ success: false, error: err.message });
    }
  });

  socket.on('room:member:kick', async ({ roomId, targetUserId, user, requesterUser }, callback) => {
    try {
      if (!roomId || !targetUserId) return;
      const res = await collaborativeRoomService.kickMember(roomId, targetUserId, user || requesterUser);
      io.to(`room_${roomId}`).emit('room:member:kicked', {
        roomId,
        userId: targetUserId,
        targetUserId: targetUserId
      });
      io.to(`room_${roomId}`).emit('room:members:updated', {
        roomId,
        members: res.members,
        createdBy: res.room.createdBy
      });
      io.to(`room_${roomId}`).emit('room:activities:updated', {
        roomId,
        activities: res.room.activities
      });
      io.emit('room:updated', {
        roomId: res.room.roomId,
        status: res.room.status,
        memberCount: res.members.length,
        createdBy: res.room.createdBy
      });
      if (typeof callback === 'function') callback({ success: true, kickedUserId: targetUserId });
    } catch (err) {
      if (typeof callback === 'function') callback({ success: false, error: err.message });
    }
  });

  // Room invite code regeneration
  socket.on('room:invite:regenerate', async ({ roomId, user }, callback) => {
    try {
      if (!roomId) return;
      const res = await collaborativeRoomService.regenerateInviteCode(roomId, user);
      io.to(`room_${roomId}`).emit('room:invite:updated', {
        roomId,
        code: res.code
      });
      io.to(`room_${roomId}`).emit('room:activities:updated', {
        roomId,
        activities: res.room.activities
      });
      if (typeof callback === 'function') callback({ success: true, code: res.code });
    } catch (err) {
      if (typeof callback === 'function') callback({ success: false, error: err.message });
    }
  });

  // Room privacy update
  socket.on('room:privacy:update', async ({ roomId, isPublic, user }, callback) => {
    try {
      if (!roomId) return;
      const res = await collaborativeRoomService.updateRoomPrivacy(roomId, isPublic, user);
      io.to(`room_${roomId}`).emit('room:privacy:updated', {
        roomId,
        isPublic: res.isPublic
      });
      io.to(`room_${roomId}`).emit('room:activities:updated', {
        roomId,
        activities: res.room.activities
      });
      if (typeof callback === 'function') callback({ success: true, isPublic: res.isPublic });
    } catch (err) {
      if (typeof callback === 'function') callback({ success: false, error: err.message });
    }
  });

  // Collaborative room playlist socket actions
  socket.on('room:playlist:add_song', async ({ roomId, playlistId, song, user }, callback) => {
    try {
      if (!roomId || !playlistId || !song) {
        if (typeof callback === 'function') callback({ success: false, error: 'Missing parameters' });
        return;
      }
      const result = await collaborativeRoomService.addSongToPlaylist(roomId, playlistId, song, user);
      if (result.alreadyExists) {
        if (typeof callback === 'function') callback({ success: false, alreadyExists: true, message: 'Song is already in this room playlist' });
        return;
      }
      io.to(`room_${roomId}`).emit('room:playlist:updated', {
        roomId,
        playlists: result.room.playlists,
        type: 'song_added',
        playlistId,
        song: result.song
      });
      io.to(`room_${roomId}`).emit('room:activities:updated', {
        roomId,
        activities: result.room.activities
      });
      if (typeof callback === 'function') callback({ success: true, song: result.song, playlist: result.playlist });
    } catch (err) {
      if (typeof callback === 'function') callback({ success: false, error: err.message });
    }
  });

  socket.on('room:playlist:delete', async ({ roomId, playlistId, user }, callback) => {
    try {
      if (!roomId || !playlistId) {
        if (typeof callback === 'function') callback({ success: false, error: 'Missing roomId or playlistId' });
        return;
      }
      const result = await collaborativeRoomService.deletePlaylist(roomId, playlistId, user);
      io.to("room_" + roomId).emit('room:playlist:updated', {
        roomId,
        playlists: result.playlists,
        type: 'playlist_deleted',
        playlistId
      });
      io.to("room_" + roomId).emit('room:activities:updated', {
        roomId,
        activities: result.room.activities
      });
      if (typeof callback === 'function') callback({ success: true, playlistId, playlists: result.playlists });
    } catch (err) {
      if (typeof callback === 'function') callback({ success: false, error: err.message });
    }
  });

  socket.on('room:playlist:remove_song', async ({ roomId, playlistId, songId }, callback) => {
    try {
      if (!roomId || !playlistId || !songId) {
        if (typeof callback === 'function') callback({ success: false, error: 'Missing parameters' });
        return;
      }
      const result = await collaborativeRoomService.removeSongFromPlaylist(roomId, playlistId, songId);
      io.to(`room_${roomId}`).emit('room:playlist:updated', {
        roomId,
        playlists: result.room.playlists,
        type: 'song_removed',
        playlistId,
        songId
      });
      io.to(`room_${roomId}`).emit('room:activities:updated', {
        roomId,
        activities: result.room.activities
      });
      if (typeof callback === 'function') callback({ success: true, playlist: result.playlist });
    } catch (err) {
      if (typeof callback === 'function') callback({ success: false, error: err.message });
    }
  });

  socket.on('room:playlist:create', async ({ roomId, name, description, user, songs }, callback) => {
    try {
      if (!roomId || !name) {
        if (typeof callback === 'function') callback({ success: false, error: 'Missing room ID or playlist name' });
        return;
      }
      const result = await collaborativeRoomService.createPlaylist(roomId, { name, description, user, songs });
      io.to(`room_${roomId}`).emit('room:playlist:updated', {
        roomId,
        playlists: result.room.playlists,
        type: 'playlist_created',
        playlist: result.playlist
      });
      io.to(`room_${roomId}`).emit('room:activities:updated', {
        roomId,
        activities: result.room.activities
      });
      if (typeof callback === 'function') callback({ success: true, playlist: result.playlist, playlists: result.room.playlists });
    } catch (err) {
      if (typeof callback === 'function') callback({ success: false, error: err.message });
    }
  });

  socket.on('leave_listening_room', ({ roomId }) => {
    try {
      if (!roomId) return;
      socket.leave(`room_${roomId}`);
      const room = listeningRooms.get(roomId);
      if (room) {
        room.participants.delete(socket.id);
        if (room.participants.size === 0) {
          listeningRooms.delete(roomId);
        } else {
          io.to(`room_${roomId}`).emit('listening_room_participants', Array.from(room.participants.values()));
        }
      }
    } catch (e) {}
  });

  socket.on('room_playback_sync', ({ roomId, currentSong, isPlaying, seekTime }) => {
    try {
      const room = listeningRooms.get(roomId);
      if (room) {
        if (currentSong !== undefined) room.currentSong = currentSong;
        if (isPlaying !== undefined) room.isPlaying = isPlaying;
        if (seekTime !== undefined) room.seekTime = seekTime;
        socket.to(`room_${roomId}`).emit('room_playback_updated', {
          currentSong: room.currentSong,
          isPlaying: room.isPlaying,
          seekTime: room.seekTime
        });
      }
    } catch (e) {}
  });

  socket.on('room_queue_add', ({ roomId, track }) => {
    try {
      const room = listeningRooms.get(roomId);
      if (room && track) {
        room.queue.push(track);
        io.to(`room_${roomId}`).emit('room_queue_updated', room.queue);
      }
    } catch (e) {}
  });

  socket.on('disconnect', () => {
    metricsService.handleVisitorDisconnect(socket.id);
    // Clean up listening rooms for this socket
    for (const [rId, r] of listeningRooms.entries()) {
      if (r.participants.has(socket.id)) {
        r.participants.delete(socket.id);
        if (r.participants.size === 0) {
          listeningRooms.delete(rId);
        } else {
          io.to(`room_${rId}`).emit('listening_room_participants', Array.from(r.participants.values()));
        }
      }
    }
    activeUserSocketMap.delete(socket.id);
    // If in Real Live Users mode, update public count immediately on disconnect
    if (liveUsersService.mode === 'real') {
      liveUsersService.broadcastDisplayCount();
    }
  });
});

// Push live metrics to authorized admin room only
setInterval(() => {
  const adminRoom = io.sockets.adapter.rooms.get('admin_room');
  if (adminRoom && adminRoom.size > 0) {
    io.to('admin_room').emit('admin_live_metrics', metricsService.getSnapshot());
  }
}, 2500);

// Helper for Admin Bootstrap Email Checking
const DEFAULT_BOOTSTRAP_ADMIN_EMAILS = [
  'pankajsss7238@gmail.com',
  'pss809352@gmail.com',
  'ps207800@gmail.com',
  'admin@afterhours.com'
];

const getAdminEmails = () => {
  const raw = process.env.ADMIN_EMAILS || DEFAULT_BOOTSTRAP_ADMIN_EMAILS.join(',');
  const list = raw.split(',').map(e => e.trim().toLowerCase()).filter(Boolean);
  return Array.from(new Set([...list, ...DEFAULT_BOOTSTRAP_ADMIN_EMAILS]));
};

const isEmailBootstrapAdmin = (email) => {
  if (!email) return false;
  const list = getAdminEmails();
  return list.includes(email.toLowerCase());
};

// Automatic administrator seeding on production startup
let hasSeededAdmin = false;
const seedDefaultAdmin = async () => {
  if (hasSeededAdmin || mongoose.connection.readyState !== 1) return;
  try {
    const adminPassword = (process.env.DEFAULT_ADMIN_PASSWORD || '').trim();
    const existing = await User.findOne({ username: 'admin@afterhours.com' }).maxTimeMS(4000);
    if (!existing && adminPassword) {
      const hashedPassword = await bcrypt.hash(adminPassword, 10);
      await User.create({
        username: 'admin@afterhours.com',
        password: hashedPassword,
        role: 'admin',
        status: 'active'
      });
      console.log('[Admin Seed] Successfully initialized default admin@afterhours.com account');
    } else if (existing && existing.role !== 'admin') {
      existing.role = 'admin';
      existing.status = 'active';
      await existing.save();
      console.log('[Admin Seed] Ensured admin@afterhours.com retains admin role');
    }

    // Ensure authorized admin emails have admin role
    await User.updateMany(
      { username: { $in: DEFAULT_BOOTSTRAP_ADMIN_EMAILS }, role: { $ne: 'admin' } },
      { $set: { role: 'admin' } }
    );
    hasSeededAdmin = true;
  } catch (err) {
    console.warn('[Admin Seed Notice]:', err.message);
  }
};

// Rate Limiting Instances
const authLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  message: 'Too many authentication attempts. Please wait a minute and try again.'
});

const searchLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 60,
  message: 'Too many search requests. Please wait a moment.'
});

// Auth Routes with Database Availability Guards
app.post(['/api/auth/register', '/auth/register'], authLimiter, async (req, res) => {
  if (!isDatabaseReady()) {
    return res.status(503).json({ error: 'Database service is temporarily unavailable. Please try again shortly.', retryable: true });
  }
  const maintenance = await cmsService.getMaintenanceConfig();
  if (maintenance?.enabled) {
    return res.status(503).json({
      error: 'Registration is temporarily unavailable due to scheduled maintenance.',
      maintenance: true,
      title: maintenance.title,
      message: maintenance.message
    });
  }
  try {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }
    const cleanUsername = username.trim().toLowerCase();
    const existing = await User.findOne({ username: cleanUsername }).select('_id').lean().maxTimeMS(4000);
    if (existing) return res.status(400).json({ error: 'Username exists' });

    const hashedPassword = await bcrypt.hash(password, 10);

    // Enforce least privilege: role is strictly 'user'
    const user = new User({
      username: cleanUsername,
      password: hashedPassword,
      role: 'user',
      status: 'active',
      likedSongs: [],
      history: [],
      searchHistory: [],
      playlists: [],
      queue: []
    });
    await user.save();
    const token = generateToken(user);

    res.json({
      message: 'User registered',
      token,
      userId: user._id,
      user: {
        id: user._id,
        userId: user._id,
        username: user.username,
        displayName: user.displayName || user.username,
        avatarUrl: user.avatarUrl || '',
        role: user.role,
        status: user.status,
        likedSongs: Array.isArray(user.likedSongs) ? user.likedSongs : [],
        history: Array.isArray(user.history) ? user.history : [],
        searchHistory: Array.isArray(user.searchHistory) ? user.searchHistory : [],
        playlists: Array.isArray(user.playlists) ? user.playlists : [],
        queue: Array.isArray(user.queue) ? user.queue : []
      }
    });
  } catch (err) {
    return sendSafeError(res, 500, 'Registration failed. Please try again.', err, 'Register');
  }
});

app.post(['/api/auth/login', '/auth/login'], authLimiter, async (req, res) => {
  if (!isDatabaseReady()) {
    return res.status(503).json({ error: 'Database service is temporarily unavailable. Please try again shortly.', retryable: true });
  }
  const clientIp = (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').toString().split(',')[0].trim();
  try {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }
    const cleanUsername = username.trim().toLowerCase();
    const cleanPassword = password.trim();
    console.log(`[Auth Login Attempt]: username="${cleanUsername}", password length=${cleanPassword.length}`);
    const user = await User.findOne({ username: cleanUsername }).maxTimeMS(4000);
    let passwordMatched = false;
    if (user && typeof user.password === 'string' && user.password !== 'google_oauth_user') {
      if (user.password.startsWith('$2')) {
        passwordMatched = await bcrypt.compare(password, user.password) || await bcrypt.compare(cleanPassword, user.password);
      } else {
        passwordMatched = user.password === password || user.password === cleanPassword;
        if (passwordMatched) {
          // Transparently upgrade legacy plaintext password to bcrypt hash
          user.password = await bcrypt.hash(password, 10);
        }
      }
    }
    if (!user || !passwordMatched) {
      console.warn(`[Auth Login Failed]: username="${cleanUsername}" - user not found or password mismatch`);
      metricsService.recordFailedLogin({
        ip: clientIp,
        username: cleanUsername,
        userAgent: req.headers['user-agent'],
        reason: 'invalid_credentials'
      });
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    if (user.status === 'suspended') {
      metricsService.recordFailedLogin({
        ip: clientIp,
        username: cleanUsername,
        userAgent: req.headers['user-agent'],
        reason: 'account_suspended'
      });
      return res.status(403).json({ error: 'Account has been suspended. Please contact support.' });
    }
    if (user.status === 'deactivated') {
      metricsService.recordFailedLogin({
        ip: clientIp,
        username: cleanUsername,
        userAgent: req.headers['user-agent'],
        reason: 'account_deactivated'
      });
      return res.status(403).json({ error: 'Account is deactivated.' });
    }

    const maintenance = await cmsService.getMaintenanceConfig();
    if (maintenance?.enabled && user.role !== 'admin') {
      return res.status(503).json({
        error: 'System is currently undergoing scheduled maintenance. Only authorized administrators can log in at this time.',
        maintenance: true,
        title: maintenance.title,
        message: maintenance.message
      });
    }

    user.lastLogin = new Date();
    await user.save();
    const token = generateToken(user);

    res.json({
      message: 'Login successful',
      token,
      userId: user._id,
      user: {
        id: user._id,
        userId: user._id,
        username: user.username,
        displayName: user.displayName || user.username,
        avatarUrl: user.avatarUrl || '',
        role: user.role,
        status: user.status,
        likedSongs: Array.isArray(user.likedSongs) ? user.likedSongs : [],
        history: Array.isArray(user.history) ? user.history : [],
        searchHistory: Array.isArray(user.searchHistory) ? user.searchHistory : [],
        playlists: Array.isArray(user.playlists) ? user.playlists : [],
        queue: Array.isArray(user.queue) ? user.queue : []
      }
    });
  } catch (err) {
    return sendSafeError(res, 500, 'Login failed. Please try again.', err, 'Login');
  }
});

app.get(['/api/user/me', '/user/me', '/api/auth/me', '/auth/me'], authenticateToken, async (req, res) => {
  try {
    const user = req.user;
    res.json({
      user: {
        id: user._id,
        userId: user._id,
        username: user.username,
        email: user.email || user.username,
        displayName: user.displayName || user.username,
        avatarUrl: user.avatarUrl || '',
        role: user.role || 'user',
        status: user.status || 'active',
        likedSongs: Array.isArray(user.likedSongs) ? user.likedSongs : [],
        history: Array.isArray(user.history) ? user.history : [],
        searchHistory: Array.isArray(user.searchHistory) ? user.searchHistory : [],
        playlists: Array.isArray(user.playlists) ? user.playlists : [],
        queue: Array.isArray(user.queue) ? user.queue : []
      }
    });
  } catch (err) {
    return sendSafeError(res, 500, 'Failed to retrieve user profile', err, 'AuthMe');
  }
});

// GET /api/auth/google endpoint for mobile/Android OAuth initiation & redirect
app.get(['/api/auth/google', '/auth/google'], async (req, res) => {
  const platform = req.query.platform || req.query.state || 'web';
  const clientId = process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || '335095702236-g3n6b7mgq2d3vbdg9qj9vv53b3nuohs7.apps.googleusercontent.com';
  
  // Clean exact redirect URI with no query parameters or trailing slashes
  const redirectUri = process.env.GOOGLE_CALLBACK_URL || 'https://afterhours-zvic.onrender.com/api/auth/google/callback';

  // If returning from Google with a code or credential
  const credential = req.query.credential || req.query.token;
  if (credential) {
    try {
      const ticket = await oauthClient.verifyIdToken({
        idToken: credential,
        audience: clientId,
      });
      const payload = ticket.getPayload();
      const email = payload?.email;
      if (email) {
        const cleanEmail = email.trim().toLowerCase();
        let user = await User.findOne({ username: cleanEmail });
        if (!user) {
          const randomSecretHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
          user = new User({
            username: cleanEmail,
            displayName: payload?.name || cleanEmail.split('@')[0],
            avatarUrl: payload?.picture || '',
            password: randomSecretHash,
            role: 'user',
            status: 'active'
          });
          await user.save();
        }
        const appToken = generateToken(user);
        if (platform === 'android') {
          return res.redirect(`web+loopra://auth?token=${encodeURIComponent(appToken)}`);
        }
        return res.redirect(`https://loopra1.vercel.app/?token=${encodeURIComponent(appToken)}`);
      }
    } catch (err) {
      console.warn('[Google OAuth GET Error]:', err.message);
    }
  }

  // Open Google OAuth with clean redirect_uri and platform passed via state parameter
  const googleAuthUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=token%20id_token&scope=openid%20email%20profile&state=${encodeURIComponent(platform)}&nonce=${Date.now()}`;
  res.redirect(googleAuthUrl);
});

// Callback for OAuth redirect
app.get(['/api/auth/google/callback', '/auth/google/callback'], async (req, res) => {
  const platform = req.query.state || req.query.platform || 'web';
  // HTML responder to extract fragment (#id_token=...) and complete authentication
  res.send(`
    <!DOCTYPE html>
    <html>
      <head><title>Authenticating with Loopra...</title></head>
      <body style="background:#09090b;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
        <div style="text-align:center;">
          <h2 style="color:#f59e0b;">Completing Loopra Sign-In...</h2>
          <p>Please wait while we redirect you back to the app.</p>
        </div>
        <script>
          const hash = window.location.hash.substring(1);
          const hashParams = new URLSearchParams(hash);
          const searchParams = new URLSearchParams(window.location.search);
          const idToken = hashParams.get('id_token') || searchParams.get('id_token') || searchParams.get('credential');
          const platform = ${JSON.stringify(platform)};
          if (idToken) {
            window.location.href = '/api/auth/google?platform=' + encodeURIComponent(platform) + '&credential=' + encodeURIComponent(idToken);
          } else {
            document.body.innerHTML = '<p style="color:#ef4444;text-align:center;margin-top:20vh;">Authentication cancelled or failed. Please reopen Loopra.</p>';
          }
        </script>
      </body>
    </html>
  `);
});

app.post(['/api/auth/google', '/auth/google'], async (req, res) => {
  if (!isDatabaseReady()) {
    return res.status(503).json({ error: 'Database service is temporarily unavailable. Please try again shortly.', retryable: true });
  }
  try {
    const { token, accessToken, access_token } = req.body;
    const effectiveAccessToken = accessToken || access_token;
    if (!token && !effectiveAccessToken) {
      return res.status(400).json({ error: 'Google authentication token is required' });
    }

    let email = '';
    let googleName = '';
    let googlePicture = '';

    if (effectiveAccessToken) {
      // Direct token verification via Google OAuth2 userinfo endpoint
      const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${effectiveAccessToken}` }
      });
      if (!userInfoRes.ok) {
        return res.status(401).json({ error: 'Invalid or expired Google access token' });
      }
      const userInfo = await userInfoRes.json();
      email = userInfo.email;
      googleName = (userInfo.name || '').trim();
      googlePicture = (userInfo.picture || '').trim();
    } else {
      // Standard ID token verification via google-auth-library
      const clientId = process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || '335095702236-g3n6b7mgq2d3vbdg9qj9vv53b3nuohs7.apps.googleusercontent.com';
      const ticket = await oauthClient.verifyIdToken({
        idToken: token,
        audience: clientId,
      });
      const payload = ticket.getPayload();
      email = payload?.email;
      googleName = (payload?.name || '').trim();
      googlePicture = (payload?.picture || '').trim();
    }

    if (!email) {
      return res.status(400).json({ error: 'Google account email could not be verified' });
    }

    const cleanEmail = email.trim().toLowerCase();
    let user = await User.findOne({ username: cleanEmail }).maxTimeMS(4000);
    const shouldBeAdmin = isEmailBootstrapAdmin(cleanEmail);

    if (!user) {
      // Check if there are no admins at all in DB, allow bootstrapping if explicitly configured
      const existingAdminsCount = await User.countDocuments({ role: 'admin' });
      const makeAdmin = shouldBeAdmin || (existingAdminsCount === 0 && process.env.BOOTSTRAP_FIRST_USER_AS_ADMIN === 'true');

      const randomSecretHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
      user = new User({
        username: cleanEmail,
        displayName: googleName || cleanEmail.split('@')[0],
        avatarUrl: googlePicture || '',
        password: randomSecretHash,
        role: makeAdmin ? 'admin' : 'user',
        status: 'active',
        lastLogin: new Date(),
        likedSongs: [],
        history: [],
        playlists: [],
        queue: []
      });
      await user.save();
    } else {
      // If user matched bootstrap admin email in environment, promote to admin
      if (shouldBeAdmin && user.role !== 'admin') {
        user.role = 'admin';
      }
      // Populate avatarUrl if empty and available from Google OAuth
      if (!user.avatarUrl && googlePicture) {
        user.avatarUrl = googlePicture;
      }
      // Populate displayName if default or empty
      if ((!user.displayName || user.displayName === user.username) && googleName) {
        user.displayName = googleName;
      }
      user.lastLogin = new Date();
      await user.save();
    }

    if (user.status === 'suspended') {
      return res.status(403).json({ error: 'Account has been suspended.' });
    }
    if (user.status === 'deactivated') {
      return res.status(403).json({ error: 'Account is deactivated.' });
    }

    const maintenance = await cmsService.getMaintenanceConfig();
    if (maintenance?.enabled && user.role !== 'admin') {
      return res.status(503).json({
        error: 'System is currently undergoing scheduled maintenance. Only authorized administrators can log in at this time.',
        maintenance: true,
        title: maintenance.title,
        message: maintenance.message
      });
    }

    const appToken = generateToken(user);

    res.json({
      message: 'Google Login successful',
      token: appToken,
      userId: user._id,
      user: {
        id: user._id,
        userId: user._id,
        username: user.username,
        displayName: user.displayName || user.username,
        avatarUrl: user.avatarUrl || '',
        role: user.role,
        status: user.status,
        likedSongs: Array.isArray(user.likedSongs) ? user.likedSongs : [],
        history: Array.isArray(user.history) ? user.history : [],
        searchHistory: Array.isArray(user.searchHistory) ? user.searchHistory : [],
        playlists: Array.isArray(user.playlists) ? user.playlists : [],
        queue: Array.isArray(user.queue) ? user.queue : []
      },
      username: user.username,
      role: user.role
    });
  } catch (err) {
    return sendSafeError(res, 401, 'Google authentication failed', err, 'GoogleAuth');
  }
});

// User Data Sync (Protected: self or admin only)
app.get(['/api/user/:id', '/user/:id'], authenticateToken, async (req, res) => {
  if (!isDatabaseReady()) {
    return res.status(503).json({ error: 'Database service is temporarily unavailable. Please retry shortly.', retryable: true });
  }
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid user ID format' });
  }
  const isOwner = req.user?._id?.toString() === req.params.id;
  const isAdmin = ['admin', 'superadmin'].includes((req.user?.role || '').toLowerCase());
  if (!isOwner && !isAdmin) {
    return res.status(403).json({ error: 'Forbidden: You may only access your own user data' });
  }
  try {
    const user = await User.findById(req.params.id)
      .select('likedSongs history searchHistory playlists queue followedArtists')
      .lean()
      .maxTimeMS(4000);
    if (!user) return res.status(404).json({ error: 'User not found' });

    // Optional pagination (?limit=&offset=) to bound heavy embedded array payloads without breaking default clients
    const rawLimit = req.query.limit !== undefined ? parseInt(req.query.limit, 10) : null;
    const rawOffset = req.query.offset !== undefined ? parseInt(req.query.offset, 10) : 0;
    const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 500) : null;
    const sliceArray = (arr) => {
      const safe = Array.isArray(arr) ? arr : [];
      return limit !== null ? safe.slice(offset, offset + limit) : safe;
    };

    res.json({
      likedSongs: sliceArray(user.likedSongs),
      history: sliceArray(user.history),
      searchHistory: sliceArray(user.searchHistory),
      playlists: sliceArray(user.playlists),
      queue: sliceArray(user.queue),
      followedArtists: sliceArray(user.followedArtists)
    });
  } catch (err) {
    return sendSafeError(res, 500, 'Failed to retrieve user data', err, 'UserGET');
  }
});

app.post(['/api/user/:id/sync', '/user/:id/sync'], authenticateToken, async (req, res) => {
  if (!isDatabaseReady()) {
    return res.status(503).json({ error: 'Database service is temporarily unavailable. Please retry shortly.', retryable: true });
  }
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid user ID format' });
  }
  const isOwner = req.user?._id?.toString() === req.params.id;
  const isAdmin = ['admin', 'superadmin'].includes((req.user?.role || '').toLowerCase());
  if (!isOwner && !isAdmin) {
    return res.status(403).json({ error: 'Forbidden: You may only sync your own user data' });
  }
  try {
    const { likedSongs, history, searchHistory, playlists, queue, followedArtists } = req.body || {};
    const update = {};
    if (Array.isArray(likedSongs)) update.likedSongs = likedSongs.slice(0, 500);
    if (Array.isArray(history)) update.history = history.slice(0, 100);
    if (Array.isArray(searchHistory)) update.searchHistory = searchHistory.slice(0, 50);
    if (Array.isArray(playlists)) update.playlists = playlists.slice(0, 100);
    if (Array.isArray(queue)) update.queue = queue.slice(0, 200);
    if (Array.isArray(followedArtists)) update.followedArtists = followedArtists.slice(0, 200);

    const user = await User.findByIdAndUpdate(
      req.params.id,
      { $set: update },
      { returnDocument: 'after', runValidators: true }
    ).maxTimeMS(4000);

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Passively observe recent like actions in AI Learning Intelligence Engine
    if (Array.isArray(likedSongs) && likedSongs.length > 0) {
      setImmediate(() => {
        const topLiked = likedSongs[0];
        if (topLiked) {
          learningEngineService.recordEvent({
            userId: user._id,
            category: 'music',
            eventType: 'like',
            metadata: {
              trackId: topLiked.id || topLiked.videoId,
              songTitle: topLiked.title,
              artistName: topLiked.artist || topLiked.channel,
              source: 'favourites'
            }
          }).catch(() => {});
        }
      });
    }

    res.json({ message: 'Synced', timestamp: Date.now() });
  } catch (err) {
    return sendSafeError(res, 500, 'Failed to sync user data', err, 'UserSync');
  }
});

// Mount UI Element Visibility Configuration (Public GET /api/ui-config, Admin PATCH /api/admin/ui-config)
app.use(['/api/admin/ui-config', '/api/ui-config/admin/ui-config', '/api/ui-config', '/ui-config'], uiConfigRoutes);

// Mount Protected Admin Routes
app.use('/api/admin', adminRoutes);
app.use('/api/admin/cms', adminCmsRoutes);
app.use('/api/admin/reviews', reviewsRoutes);
app.use(['/api/admin/features', '/api/features', '/api/admin/voice-control', '/api/voice-control', '/features'], featureFlagsRouter);
app.use(['/api/voice-agent', '/api/features/voice-agent', '/voice-agent'], voiceAgentRouter);
app.use(['/api/music', '/music', '/api/features/music'], musicValidationRouter);

// Mount Dedicated Artist Profile System
app.use(['/api/artists', '/artists', '/api/artist', '/artist'], artistRoutes);

// Mount Public Ratings & Reviews
app.use(['/api/reviews', '/reviews'], reviewsRoutes);

// Mount Public CMS Routes & App Version Manifest
app.use(['/api/cms', '/cms'], cmsRoutes);
// Mount UI Element Visibility Configuration (Public GET /api/ui-config, Admin PATCH /api/admin/ui-config)
app.use(['/api/ui-config', '/ui-config', '/api/admin/ui-config'], uiConfigRoutes);
app.get(['/api/app-version', '/api/version'], (req, res) => {
  try {
    res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');
    const versionPath = path.resolve(__dirname, '../version.json');
    if (fs.existsSync(versionPath)) {
      const versionData = JSON.parse(fs.readFileSync(versionPath, 'utf8'));
      return res.json(versionData);
    }
    res.json({
      versionName: '2.1',
      versionCode: 21,
      downloadUrl: 'https://raw.githubusercontent.com/pankaj723880/AfterHours/main/frontend/public/Loopra.apk',
      directApkUrl: 'https://raw.githubusercontent.com/pankaj723880/AfterHours/main/frontend/public/Loopra.apk',
      externalApkUrl: 'https://raw.githubusercontent.com/pankaj723880/AfterHours/main/frontend/public/Loopra.apk',
      releaseNotes: 'Official Loopra release',
      releaseDate: new Date().toISOString(),
      minSdkVersion: 24,
      fileSize: 5744624,
      sha256: 'dfce0692abb49a0db10422978214e6893c564dc69ead1d839e7cc8e8d6aa4b59'
    });
  } catch (err) {
    return sendSafeError(res, 500, 'Failed to read app version', err, 'AppVersion');
  }
});

// Mount Offline Licensing & Authorized Audio Download Routes
app.use(['/api/offline', '/offline'], offlineRoutes);

// Mount Profile & Social Features (Public Profiles, Follows, Collaborative Playlists)
app.use(['/api/user', '/user'], profileRoutes);

// Mount Collaborative Rooms & Room Playlists
app.use(['/api/rooms', '/rooms'], roomsRouter);

// Mount Social Listening Activity Feed
app.use(['/api/activity', '/activity'], activityRoutes);

// Mount Mood-to-Music AI Recommendation Engine
app.use(['/api/mood', '/mood'], moodRoutes);

// Mount Verified Real Indian Radio Streaming Routes
app.use(['/api/radio', '/radio'], radioRoutes);

// Mount Unified Home Page Feed & Personalized Recommendations
app.use(['/api/home-feed', '/home-feed'], homeFeedRoutes);
app.use(['/api/recommendations', '/recommendations'], recommendationRoutes);
app.use(['/api/analytics', '/analytics'], analyticsRoutes);
app.post('/api/listening-events', optionalAuth, async (req, res, next) => {
  req.app_io = io;
  return handleListeningEvent(req, res, next);
});
app.get('/api/listening-stats', authenticateToken, async (req, res) => {
  try {
    const userId = req.user._id || req.user.userId || req.user.id;
    const timezone = req.query.timezone || 'UTC';
    const forceRefresh = req.query.forceRefresh === 'true';

    const result = await analyticsService.getUnifiedOverview(userId, { timezone, forceRefresh });
    res.json(result);
  } catch (err) {
    return sendSafeError(res, 500, 'Failed to retrieve listening statistics', err, 'ListeningStats');
  }
});

// Mount Loopra AI Music Companion & External Song Recognition
app.use(['/api/ai-music', '/ai-music'], aiMusicRoutes);
app.use(['/api/chat', '/chat'], chatRouter);
app.use(['/api/chatbuddy/learning', '/chatbuddy/learning'], chatBuddyLearningRouter);

// Mount AI Learning Intelligence Engine (Passive Observation & Admin Intelligence)
app.use(['/api/learning-intelligence', '/learning-intelligence'], learningRoutes);

// YouTube API Search with In-Memory Caching & Rotating Keys
const searchCache = new Map();
const SEARCH_CACHE_TTL = 12 * 60 * 60 * 1000; // 12 hours TTL for general queries
const POPULAR_SEARCH_CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours TTL for high-frequency/popular queries
const deadApiKeys = new Map(); // key -> { reason, time }
const isKeyDead = (key) => {
  if (!key) return true;
  const dead = deadApiKeys.get(key);
  if (!dead) return false;
  // If dead for over 15 minutes, allow retrying (e.g. rate limit window passed)
  if (Date.now() - dead.time > 15 * 60 * 1000 && dead.reason !== 'invalid') {
    deadApiKeys.delete(key);
    return false;
  }
  return true;
};

// Curated list of popular queries to prioritize with extended caching
const POPULAR_QUERY_PATTERNS = [
  /arijit/i, /bollywood/i, /punjabi/i, /lofi/i, /90s/i, /kk/i, /coke studio/i,
  /anuv jain/i, /sufi/i, /trending/i, /hits/i, /romantic/i, /sad songs/i, /retro/i
];

// Error 150 / 101 embed-blocked videoId cache (24h TTL, bounded to 2000 entries)
const BLOCKED_VIDEO_TTL_MS = 24 * 60 * 60 * 1000;
const blockedVideoIds = new Map();
const inFlightSearchRequests = new Map();
const SEARCH_STALE_TTL_MS = 24 * 60 * 60 * 1000;

const isVideoIdBlocked = (videoId) => {
  if (!videoId) return false;
  const ts = blockedVideoIds.get(String(videoId).trim());
  if (!ts) return false;
  if (Date.now() - ts > BLOCKED_VIDEO_TTL_MS) {
    blockedVideoIds.delete(String(videoId).trim());
    return false;
  }
  return true;
};

app.post('/api/youtube/blocked', (req, res) => {
  const rawId = (req.body?.videoId || req.query?.videoId || '').toString().trim();
  const cleanId = rawId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  if (!cleanId) {
    return res.status(400).json({ error: 'Valid videoId is required' });
  }
  if (blockedVideoIds.size >= 2000) {
    const oldest = blockedVideoIds.keys().next().value;
    if (oldest) blockedVideoIds.delete(oldest);
  }
  blockedVideoIds.set(cleanId, Date.now());
  return res.json({ success: true, videoId: cleanId });
});

app.get('/api/youtube/blocked', (req, res) => {
  const now = Date.now();
  const active = [];
  for (const [id, ts] of blockedVideoIds.entries()) {
    if (now - ts <= BLOCKED_VIDEO_TTL_MS) active.push(id);
    else blockedVideoIds.delete(id);
  }
  res.json({ success: true, count: active.length, videoIds: active });
});

const getCachedSearch = (key, queryStr = '', { allowStale = false } = {}) => {
  const cached = searchCache.get(key);
  if (!cached) return null;
  const age = Date.now() - cached.timestamp;
  const isPopular = queryStr && POPULAR_QUERY_PATTERNS.some(p => p.test(queryStr));
  const ttl = isPopular ? POPULAR_SEARCH_CACHE_TTL : SEARCH_CACHE_TTL;
  const maxTtl = allowStale ? SEARCH_STALE_TTL_MS : ttl;
  if (age < maxTtl) {
    // Sanitize cached items to ensure no non-music or Error-150 blocked items persist
    if (cached.data && Array.isArray(cached.data.items)) {
      const cleanItems = cached.data.items.filter(item => {
        const vid = item?.id?.videoId || (typeof item?.id === 'string' ? item.id : null) || item?.videoId;
        if (!vid || isVideoIdBlocked(vid)) return false;
        const testTrack = {
          id: vid,
          title: item?.snippet?.title || item?.title || '',
          channel: item?.snippet?.channelTitle || item?.channel || item?.artist || '',
          artist: item?.snippet?.channelTitle || item?.channel || item?.artist || ''
        };
        return isValidMusicTrack(testTrack);
      });
      if (cleanItems.length === 0) {
        if (age >= ttl) searchCache.delete(key);
        return null;
      }
      return {
        ...cached.data,
        items: cleanItems,
        ...(age >= ttl ? { stale: true } : {})
      };
    }
    return cached.data;
  }
  if (age >= SEARCH_STALE_TTL_MS) {
    searchCache.delete(key);
  }
  return null;
};

const setCachedSearch = (key, data) => {
  if (!data) return;
  // Strictly filter items before caching so non-music items never persist in cached responses
  let cleanData = data;
  if (data && Array.isArray(data.items)) {
    const cleanItems = data.items.filter(item => {
      const vid = item?.id?.videoId || (typeof item?.id === 'string' ? item.id : null) || item?.videoId;
      const testTrack = {
        id: vid,
        title: item?.snippet?.title || item?.title || '',
        channel: item?.snippet?.channelTitle || item?.channel || item?.artist || '',
        artist: item?.snippet?.channelTitle || item?.channel || item?.artist || ''
      };
      return isValidMusicTrack(testTrack);
    });
    cleanData = {
      ...data,
      items: cleanItems
    };
  }

  if (searchCache.size > 1000) {
    const oldestKey = searchCache.keys().next().value;
    searchCache.delete(oldestKey);
  }
  searchCache.set(key, { data: cleanData, timestamp: Date.now() });
};

const rawSearchPoolCache = new Map();
const POOL_CACHE_TTL = 30 * 60 * 1000; // 30 minutes

const decodeHtml = (str = '') => {
  return str
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
};

const parsePageTokenOffset = (token) => {
  if (!token || typeof token !== 'string') return 0;
  try {
    const clean = token.trim();
    const buf = Buffer.from(clean, 'base64');
    if (buf.length >= 2 && buf[0] === 8) {
      return buf[1];
    }
    const num = parseInt(clean, 10);
    if (!isNaN(num) && num > 0) return num;
  } catch (e) {}
  return 0;
};

const createPageToken = (offset) => {
  const safeOffset = Math.min(Math.max(offset, 0), 250);
  return Buffer.from([8, safeOffset, 16, 0]).toString('base64').replace(/=+$/, '');
};

// Curated fallbacks if YouTube scrapers hit 429 rate limit or keys are exhausted
app.get('/api/youtube/keys/status', async (req, res) => {
  try {
    const summary = await getYoutubeKeyStatusSummary();
    res.json(summary);
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve YouTube key status summary' });
  }
});
// Strictly single-song entries only (no jukeboxes, albums, mashups or medleys)
const FALLBACK_TRENDING = [
  { id: { videoId: 'RLzC55ai0eo' }, snippet: { title: 'Heeriye (Official Video) - Jasleen Royal ft Arijit Singh', channelTitle: 'Jasleen Royal', thumbnails: { high: { url: 'https://i.ytimg.com/vi/RLzC55ai0eo/hqdefault.jpg' } } } },
  { id: { videoId: 'WWIfHemqSEA' }, snippet: { title: 'Tujhko - Love Song - Arijit Singh', channelTitle: 'iPop Superhits', thumbnails: { high: { url: 'https://i.ytimg.com/vi/WWIfHemqSEA/hqdefault.jpg' } } } },
  { id: { videoId: 'IJJX39HRvlc' }, snippet: { title: 'Mere Humdum | New Songs 2026', channelTitle: 'Vatsal Bhoya', thumbnails: { high: { url: 'https://i.ytimg.com/vi/IJJX39HRvlc/hqdefault.jpg' } } } },
  { id: { videoId: 'BddP6PYo2gs' }, snippet: { title: 'Kesariya (Official Video) - Brahmāstra | Arijit Singh', channelTitle: 'Sony Music India', thumbnails: { high: { url: 'https://i.ytimg.com/vi/BddP6PYo2gs/hqdefault.jpg' } } } },
  { id: { videoId: 'mH_LFkWxpI0' }, snippet: { title: 'Lover (Official Music Video) - Diljit Dosanjh', channelTitle: 'Diljit Dosanjh', thumbnails: { high: { url: 'https://i.ytimg.com/vi/mH_LFkWxpI0/hqdefault.jpg' } } } },
  { id: { videoId: 'Umqb9KENgmk' }, snippet: { title: 'Tum Hi Ho (Official Video) - Aashiqui 2 | Arijit Singh', channelTitle: 'T-Series', thumbnails: { high: { url: 'https://i.ytimg.com/vi/Umqb9KENgmk/hqdefault.jpg' } } } }
];

const FALLBACK_ALBUMS = [
  { id: { videoId: 'Umqb9KENgmk' }, snippet: { title: 'Tum Hi Ho (Official Video) - Aashiqui 2 | Arijit Singh', channelTitle: 'T-Series', thumbnails: { high: { url: 'https://i.ytimg.com/vi/Umqb9KENgmk/hqdefault.jpg' } } } },
  { id: { videoId: 'jHNNMj5bNQw' }, snippet: { title: 'Kabira (Full Song) - Yeh Jawaani Hai Deewani | Tochi Raina, Rekha Bhardwaj', channelTitle: 'T-Series', thumbnails: { high: { url: 'https://i.ytimg.com/vi/jHNNMj5bNQw/hqdefault.jpg' } } } },
  { id: { videoId: 'VOLKJJvfAbg' }, snippet: { title: 'Bekhayali (Official Video) - Kabir Singh | Sachet Tandon', channelTitle: 'T-Series', thumbnails: { high: { url: 'https://i.ytimg.com/vi/VOLKJJvfAbg/hqdefault.jpg' } } } },
  { id: { videoId: 'iAIBF2ngbWY' }, snippet: { title: 'Pehle Bhi Main (Full Video) - ANIMAL | Vishal Mishra', channelTitle: 'T-Series', thumbnails: { high: { url: 'https://i.ytimg.com/vi/iAIBF2ngbWY/hqdefault.jpg' } } } },
  { id: { videoId: 'T94PHkuydcw' }, snippet: { title: 'Kun Faya Kun - Rockstar | A.R. Rahman', channelTitle: 'T-Series', thumbnails: { high: { url: 'https://i.ytimg.com/vi/T94PHkuydcw/hqdefault.jpg' } } } },
  { id: { videoId: 'ZsAOnmByy38' }, snippet: { title: 'Zara Sa (Official Video) - Jannat | KK, Pritam', channelTitle: 'Sony Music India', thumbnails: { high: { url: 'https://i.ytimg.com/vi/ZsAOnmByy38/hqdefault.jpg' } } } }
];

const FALLBACK_RADIO = [
  { id: { videoId: 'inEu2qQuGZ8' }, snippet: { title: 'Sunn Raha Hai Na Tu (Female) - Aashiqui 2 | Shreya Ghoshal', channelTitle: 'T-Series', thumbnails: { high: { url: 'https://i.ytimg.com/vi/inEu2qQuGZ8/hqdefault.jpg' } } } },
  { id: { videoId: 'bKZTnnFU9HA' }, snippet: { title: 'Kuch Kuch Hota Hai (Title Track) | Alka Yagnik, Udit Narayan', channelTitle: 'Sony Music India', thumbnails: { high: { url: 'https://i.ytimg.com/vi/bKZTnnFU9HA/hqdefault.jpg' } } } },
  { id: { videoId: 'mH_LFkWxpI0' }, snippet: { title: 'Lover - Diljit Dosanjh', channelTitle: 'Diljit Dosanjh', thumbnails: { high: { url: 'https://i.ytimg.com/vi/mH_LFkWxpI0/hqdefault.jpg' } } } },
  { id: { videoId: 'T94PHkuydcw' }, snippet: { title: 'Kun Faya Kun - A.R. Rahman', channelTitle: 'T-Series', thumbnails: { high: { url: 'https://i.ytimg.com/vi/T94PHkuydcw/hqdefault.jpg' } } } },
  { id: { videoId: 'RLzC55ai0eo' }, snippet: { title: 'Heeriye - Jasleen Royal ft Arijit Singh', channelTitle: 'Jasleen Royal', thumbnails: { high: { url: 'https://i.ytimg.com/vi/RLzC55ai0eo/hqdefault.jpg' } } } },
  { id: { videoId: 'WWIfHemqSEA' }, snippet: { title: 'Tujhko - Arijit Singh', channelTitle: 'iPop Superhits', thumbnails: { high: { url: 'https://i.ytimg.com/vi/WWIfHemqSEA/hqdefault.jpg' } } } }
];

const getCuratedFallback = (queryStr) => {
  const q = (queryStr || '').toLowerCase().trim();
  if (!q) return null;
  if (q === 'trending' || q === 'trending songs') return FALLBACK_TRENDING;

  const queryWords = q.split(/\s+/).filter(w => w.length > 2);
  if (Array.isArray(CORE_CATALOG_TRACKS) && CORE_CATALOG_TRACKS.length > 0 && queryWords.length > 0) {
    const catalogMatches = CORE_CATALOG_TRACKS.filter(t => {
      const title = (t.title || '').toLowerCase();
      const artist = (t.artist || t.channel || '').toLowerCase();
      const genre = (t.genre || '').toLowerCase();
      const mood = (t.mood || '').toLowerCase();
      const combined = `${title} ${artist} ${genre} ${mood}`;
      return queryWords.every(w => combined.includes(w)) || (artist.length > 2 && q.includes(artist));
    });

    if (catalogMatches.length > 0) {
      return catalogMatches.map(t => ({
        id: { videoId: t.id || t.videoId },
        snippet: {
          title: t.title,
          channelTitle: t.artist || t.channel || 'Loopra Curated',
          thumbnails: {
            high: { url: t.thumbnail },
            medium: { url: t.thumbnail },
            default: { url: t.thumbnail }
          }
        }
      }));
    }
  }

  // Never substitute unrelated default/90s tracks for specific queries
  return null;
};

const sanitizeApiKey = (key) => {
  if (typeof key !== 'string') return '';
  let clean = key.trim().replace(/^['"]|['"]$/g, '');
  if (clean.startsWith('AIzaSy') && clean.length > 39) {
    clean = clean.slice(0, 39);
  }
  return clean;
};

// Parse single or comma/newline/space-separated keys
const parseKeyList = (raw) => {
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split(/[,\r\n\s]+/)
    .map(sanitizeApiKey)
    .filter(Boolean);
};

// In-memory cache for DB YouTube API keys with short 10s TTL
let cachedDbYoutubeKeys = [];
let lastDbYoutubeKeysFetch = 0;

export const refreshDbYoutubeKeys = async () => {
  try {
    if (mongoose.connection.readyState === 1) {
      const dbKeys = await ApiKey.find({ service: 'youtube', isExhausted: false }).select('key').lean();
      cachedDbYoutubeKeys = dbKeys.map(d => sanitizeApiKey(d.key)).filter(Boolean);
      lastDbYoutubeKeysFetch = Date.now();
    }
  } catch (e) {
    // Fail silently, use in-memory / env fallback
  }
};

export const getYoutubeApiKeys = () => {
  // Trigger non-blocking async refresh if cache is older than 10 seconds
  if (Date.now() - lastDbYoutubeKeysFetch > 10000) {
    refreshDbYoutubeKeys();
  }

  const combinedKeys = [
    ...cachedDbYoutubeKeys,
    ...parseKeyList(process.env.VITE_YOUTUBE_API_KEYS),
    ...parseKeyList(process.env.YOUTUBE_API_KEYS),
    ...parseKeyList(process.env.VITE_YOUTUBE_KEYS),
    ...parseKeyList(process.env.YOUTUBE_KEYS),
  ];

  const discreteKeys = [
    process.env.YOUTUBE_KEY_1 || process.env.VITE_YOUTUBE_KEY_1,
    process.env.YOUTUBE_KEY_2 || process.env.VITE_YOUTUBE_KEY_2,
    process.env.YOUTUBE_KEY_3 || process.env.VITE_YOUTUBE_KEY_3,
    process.env.YOUTUBE_KEY_4 || process.env.VITE_YOUTUBE_KEY_4,
    process.env.YOUTUBE_KEY_5 || process.env.VITE_YOUTUBE_KEY_5,
    process.env.YOUTUBE_KEY_6 || process.env.VITE_YOUTUBE_KEY_6,
    process.env.YOUTUBE_KEY_7 || process.env.VITE_YOUTUBE_KEY_7,
    process.env.YOUTUBE_KEY_8 || process.env.VITE_YOUTUBE_KEY_8,
    process.env.YOUTUBE_KEY_9 || process.env.VITE_YOUTUBE_KEY_9,
    process.env.YOUTUBE_KEY_10 || process.env.VITE_YOUTUBE_KEY_10,
    process.env.YOUTUBE_API_KEY,
  ].map(sanitizeApiKey).filter(Boolean);

  const unique = [];
  const seen = new Set();
  for (const k of [...combinedKeys, ...discreteKeys]) {
    if (k && !seen.has(k)) {
      seen.add(k);
      unique.push(k);
    }
  }
  return unique;
};

let currentApiKeyIndex = 0;
export const rotateApiKey = () => {
  const keys = getYoutubeApiKeys().filter(k => !isKeyDead(k));
  if (keys.length > 0) {
    currentApiKeyIndex = (currentApiKeyIndex + 1) % keys.length;
  }
};

// Helper: Enforce Music Search & Selection Rules:
// 1. DEFAULT LANGUAGE: Hindi / Bollywood songs matching mood
// 2. MAINSTREAM ARTISTS ONLY: Arijit Singh, Atif Aslam, Shreya Ghoshal, Vishal Mishra, etc.
// 3. NO JUNK / AI / LOW-VIEWS: Official audio, lyrical videos, top labels
export const normalizeMusicSearchQuery = (rawQuery = '') => {
  if (!rawQuery || typeof rawQuery !== 'string') return '';
  const clean = rawQuery.trim();
  const lower = clean.toLowerCase();

  const hasLanguage = /\b(english|punjabi|tamil|telugu|bengali|marathi|kannada|malayalam|bhojpuri|haryanvi|gujarati|rajasthani|odia|kpop|spanish|french|urdu)\b/i.test(lower);
  const isRegionalArtist = /\b(pawan singh|khesari|silpi raj|ritesh pandey|manoj tiwari|nirahua|neelkamal|arvind akela|kallu|pramod premi|sharda sinha|sapna choudhary|renuka panwar|gulzaar|sidhu moose|diljit|karan aujla|shubh|ammy virk|anirudh|sid sriram)\b/i.test(lower);
  const isGenericOrMood = (
    /^(songs?|music|gaana|gaane|track|tracks|top songs?|popular songs?|trending songs?|latest songs?|hit songs?)$/i.test(lower) ||
    /^(romantic|sad|relaxing|chill|party|dance|energetic|gym|workout|heartbreak|love|soothing|focus|happy|monsoon|rainy|drive|road trip)\s*(?:songs?|music|tracks?|gaana|vibes?)?$/i.test(lower) ||
    /\b(koi\s+(?:achha\s+)?(?:gaana|song)|kuch\s+(?:achha\s+)?(?:sunao|bajao|chalao))\b/i.test(lower)
  );

  if (!hasLanguage && !isRegionalArtist && isGenericOrMood) {
    if (/\b(romantic|love|dil|pyaar)\b/i.test(lower)) {
      return 'Arijit Singh Shreya Ghoshal romantic bollywood hindi songs official audio';
    }
    if (/\b(sad|dard|heartbreak|alone)\b/i.test(lower)) {
      return 'Arijit Singh Atif Aslam sad hindi songs official audio';
    }
    if (/\b(relax|chill|sukoon|peaceful|soothing|lofi)\b/i.test(lower)) {
      return 'Vishal Mishra Arijit Singh relaxing hindi songs official audio';
    }
    if (/\b(party|dance|club|dj)\b/i.test(lower)) {
      return 'Bollywood party dance hits official video';
    }
    if (/\b(gym|workout|energy|motivat)\b/i.test(lower)) {
      return 'Bollywood high energy workout songs official';
    }
    return 'Arijit Singh top bollywood hindi songs official';
  }

  // If query is an artist or song name followed by generic words like "hits", "hit songs", "top songs", "best songs"
  // (e.g., "Arijit Singh hits" -> "Arijit Singh songs official"), normalize so YouTube returns rich individual tracks
  // rather than multi-hour jukebox compilations
  const strippedHits = clean.replace(/\b(?:latest\s+hits|greatest\s+hits|all\s+hits|super\s*hits?|hit\s+songs?|hits|top\s+songs?|best\s+songs?)\b/gi, '').trim();
  if (strippedHits && strippedHits !== clean && strippedHits.length >= 3) {
    return `${strippedHits} songs official`;
  }

  return clean;
};

app.get(['/api/youtube/search', '/api/search', '/search'], searchLimiter, async (req, res) => {
  try {
  const SEARCH_DEADLINE_MS = 7000;
  const searchStartMs = Date.now();
  const hasSearchBudget = () => (Date.now() - searchStartMs) < SEARCH_DEADLINE_MS;

  const { q, pageToken } = req.query;
  if (!q || !q.toString().trim()) {
    return res.json({ items: [], nextPageToken: null });
  }

  const rawQueryStr = q.toString().trim();
  const queryStr = normalizeMusicSearchQuery(rawQueryStr);
  const pageTokenStr = (pageToken || req.query.continuation || '').toString().trim();
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 50);
  const cacheKey = `${queryStr.toLowerCase()}_${limit}_${pageTokenStr}`;

  // Record search term in music metrics
  metricsService.recordMusicEvent({ type: 'search', query: queryStr });

  // Passively observe search in AI Learning Intelligence Engine if authenticated
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    try {
      const decoded = verifyToken(authHeader.replace('Bearer ', ''));
      if (decoded && decoded.userId) {
        setImmediate(() => {
          learningEngineService.recordEvent({
            userId: decoded.userId,
            category: 'discovery',
            eventType: 'search',
            metadata: { searchQuery: queryStr }
          }).catch(() => {});
        });
      }
    } catch (e) {}
  }

  const cached = getCachedSearch(cacheKey, queryStr);
  if (cached) {
    if (Array.isArray(cached)) {
      return res.json({ items: cached, nextPageToken: null });
    }
    return res.json(cached);
  }

  // Deduplicate concurrent identical searches on Render
  if (inFlightSearchRequests.has(cacheKey)) {
    try {
      const sharedPayload = await inFlightSearchRequests.get(cacheKey);
      if (sharedPayload) return res.json(sharedPayload);
    } catch (_) {}
  }

  const executeSearch = async () => {

  // 1. Try YouTube Data API v3 with centralized key resolver (DB prioritized, then env fallback)
  let eligibleKeyRecords = [];
  try {
    eligibleKeyRecords = (await getEligibleKeys('youtube')).filter(k => !isKeyDead(k.key));
  } catch (keyErr) {
    console.warn('[YouTube Search] Key lookup failed:', keyErr.message);
  }

  if (eligibleKeyRecords.length > 0) {
    const maxKeyTries = Math.min(eligibleKeyRecords.length, 2);
    for (let i = 0; i < maxKeyTries; i++) {
      if (!hasSearchBudget()) break;
      const keyInfo = eligibleKeyRecords[i];
      const apiKey = keyInfo.key;
      try {
        // Use single search.list call with maxResults=50 (YouTube API v3 per-request maximum)
        // to maximize candidate tracks for filtering in 1 call (100 quota units)
        const params = {
          part: 'snippet',
          type: 'video',
          maxResults: 50,
          q: queryStr,
          key: apiKey
        };
        if (pageTokenStr) {
          params.pageToken = pageTokenStr;
        }

        const response = await axios.get('https://www.googleapis.com/youtube/v3/search', {
          params,
          timeout: 6000
        });

        if (response.data && Array.isArray(response.data.items)) {
          // Record key success telemetry & quota usage (100 units for search.list)
          await recordKeySuccess(keyInfo);
          await recordQuotaUsage(keyInfo, 100);

          let rawMapped = response.data.items.map(item => {
            const videoId = item.id?.videoId || item.id;
            return {
              id: videoId,
              title: decodeHtml(item.snippet?.title || ''),
              channel: decodeHtml(item.snippet?.channelTitle || 'Unknown'),
              thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
            };
          });

          // Fetch contentDetails / duration via videos.list in a single batched call if video IDs exist
          const videoIds = rawMapped.map(t => t.id).filter(id => id && typeof id === 'string' && id.length >= 5);
          if (videoIds.length > 0) {
            try {
              const vidRes = await axios.get('https://www.googleapis.com/youtube/v3/videos', {
                params: {
                  part: 'contentDetails',
                  id: videoIds.slice(0, 50).join(','),
                  key: apiKey
                },
                timeout: 5000
              });
              await recordQuotaUsage(keyInfo, 1); // videos.list costs 1 quota unit
              if (vidRes.data && Array.isArray(vidRes.data.items)) {
                const durationMap = new Map();
                for (const vItem of vidRes.data.items) {
                  if (vItem.id && vItem.contentDetails?.duration) {
                    durationMap.set(vItem.id, vItem.contentDetails.duration);
                  }
                }
                rawMapped = rawMapped.map(track => {
                  const isoDur = durationMap.get(track.id);
                  return isoDur ? { ...track, duration: isoDur } : track;
                });
              }
            } catch (vidErr) {
              // Non-blocking duration fetch fallback
            }
          }

          const singleSongs = filterSingleSongs(rawMapped);
          const validationResults = await Promise.all(
            singleSongs.map(item =>
              musicValidationService.validateTrack(item).catch(() => ({ eligible: true, category: 'music' }))
            )
          );
          const musicValidated = [];
          for (let j = 0; j < singleSongs.length; j++) {
            const item = singleSongs[j];
            const vRes = validationResults[j];
            if (vRes?.eligible) {
              musicValidated.push({
                ...item,
                isMusic: true,
                musicCategory: vRes.category
              });
            }
          }
          const finalTracks = musicValidated.slice(0, limit);
          const items = finalTracks.map(item => ({
            id: { videoId: item.id },
            snippet: {
              title: item.title,
              channelTitle: item.channel,
              thumbnails: {
                medium: { url: `https://i.ytimg.com/vi/${item.id}/mqdefault.jpg` },
                default: { url: `https://i.ytimg.com/vi/${item.id}/mqdefault.jpg` }
              }
            }
          }));

          metricsService.recordYouTube('api');
          const resultPayload = {
            items,
            nextPageToken: response.data.nextPageToken || null
          };
          setCachedSearch(cacheKey, resultPayload);

          // Asynchronously persist fetched single tracks to shared CachedSong collection
          setImmediate(() => {
            personalizedFeedService.bulkUpsertSongs(finalTracks).catch(() => {});
          });

          return resultPayload;
        }
      } catch (apiErr) {
        const status = apiErr.response?.status;
        const errData = apiErr.response?.data?.error;
        const errMsg = errData?.message || apiErr.message;
        const errReason = errData?.errors?.[0]?.reason || '';
        console.warn(`[YouTube API Upstream] Key attempt failed (${status}):`, errMsg);

        // Record key failure in centralized telemetry with quota tracking
        await recordKeyFailure(keyInfo, {
          status,
          reason: errReason,
          message: errMsg
        });
        await recordQuotaError(keyInfo, {
          status,
          reason: errReason,
          message: errMsg
        });

        if (status === 400 || (errMsg && errMsg.includes('API key not valid')) || errReason === 'keyInvalid') {
          deadApiKeys.set(apiKey, { reason: 'invalid', time: Date.now() });
          metricsService.recordYouTube('invalid_key');
        } else if (status === 403 || errReason === 'quotaExceeded' || errReason === 'dailyLimitExceeded' || (errMsg && errMsg.includes('quota'))) {
          deadApiKeys.set(apiKey, { reason: 'quota', time: Date.now() });
          metricsService.recordYouTube('quota');
        } else if (status === 429 || errReason === 'rateLimitExceeded' || errReason === 'userRateLimitExceeded') {
          deadApiKeys.set(apiKey, { reason: 'rate_limit', time: Date.now() });
          metricsService.recordYouTube('rate_limit');
        } else if (status >= 500) {
          deadApiKeys.set(apiKey, { reason: 'server_error', time: Date.now() });
          metricsService.recordYouTube('server_error');
        }
      }
    }
  }

  // 2. Pure JS yt-search fallback with pagination support if official keys are exhausted, rate-limited, or unconfigured
  try {
    const pageOffset = parsePageTokenOffset(pageTokenStr);
    const poolKey = queryStr.toLowerCase();
    let cachedPool = rawSearchPoolCache.get(poolKey);

    if (!cachedPool || (Date.now() - cachedPool.timestamp > POOL_CACHE_TTL)) {
      cachedPool = { videos: [], timestamp: Date.now() };
      rawSearchPoolCache.set(poolKey, cachedPool);
    }

    // Top up the pool if needed until we have enough tracks for this page
    let fetchPage = Math.floor(cachedPool.videos.length / 20) + 1;
    while (cachedPool.videos.length < pageOffset + limit && fetchPage <= 2 && hasSearchBudget()) {
      try {
        const searchPromise = ytSearch({
          query: queryStr,
          page: fetchPage
        });
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error('yt-search timeout after 5000ms')), 5000)
        );
        const searchResult = await Promise.race([searchPromise, timeoutPromise]);
        let incoming = (searchResult?.videos || []);
        if (incoming.length === 0 && searchResult?.all) {
          incoming = searchResult.all.filter(v => v.videoId || v.type === 'video');
        }

        if (incoming.length > 0) {
          const singleSongs = filterSingleSongs(incoming);
          const seenIds = new Set(cachedPool.videos.map(v => v.id || v.videoId));
          const toValidate = singleSongs.filter(v => {
            const vid = v.id || v.videoId;
            return vid && !seenIds.has(vid);
          });
          const validationResults = await Promise.all(
            toValidate.map(v => musicValidationService.validateTrack(v).catch(() => ({ eligible: true, category: 'music' })))
          );
          for (let j = 0; j < toValidate.length; j++) {
            const v = toValidate[j];
            const vRes = validationResults[j];
            if (vRes?.eligible) {
              // Rule 3: Reject low-view videos when view counts are present and higher-view items exist
              if (typeof v.views === 'number' && v.views < 20000 && !isMainstreamArtist(v.title || '') && !isOfficialChannel(v.channel || v.author?.name || '')) {
                continue;
              }
              seenIds.add(v.id || v.videoId);
              cachedPool.videos.push({
                ...v,
                isMusic: true,
                musicCategory: vRes.category
              });
            }
          }
        }
      } catch (err) {
        break;
      }
      fetchPage++;
    }

    // Sort cachedPool by Mainstream Artist & Official Label priority
    cachedPool.videos.sort((a, b) => {
      const aTitle = a.title || '';
      const bTitle = b.title || '';
      const aChan = a.channel || a.author?.name || '';
      const bChan = b.channel || b.author?.name || '';
      const aScore = (isMainstreamArtist(aTitle) || isMainstreamArtist(aChan) ? 4 : 0) + (isOfficialChannel(aChan) ? 2 : 0);
      const bScore = (isMainstreamArtist(bTitle) || isMainstreamArtist(bChan) ? 4 : 0) + (isOfficialChannel(bChan) ? 2 : 0);
      return bScore - aScore;
    });

    // If still need more to fill the page, top up from relevant curated catalog tracks
    if (cachedPool.videos.length < pageOffset + limit && Array.isArray(CORE_CATALOG_TRACKS)) {
      const qLower = queryStr.toLowerCase();
      const catalogMatches = CORE_CATALOG_TRACKS.filter(t => {
        const title = (t.title || '').toLowerCase();
        const artist = (t.artist || t.channel || '').toLowerCase();
        return title.includes(qLower) || artist.includes(qLower) || qLower.includes(artist);
      });
      const seenIds = new Set(cachedPool.videos.map(v => v.id || v.videoId));
      for (const t of catalogMatches) {
        const vid = t.id || t.videoId;
        if (vid && !seenIds.has(vid)) {
          seenIds.add(vid);
          cachedPool.videos.push({
            id: vid,
            videoId: vid,
            title: t.title,
            channel: t.artist || t.channel,
            author: { name: t.artist || t.channel }
          });
        }
      }
    }

    if (cachedPool.videos.length > 0) {
      const pagedVideos = cachedPool.videos.slice(pageOffset, pageOffset + limit);
      const chosen = pagedVideos.length > 0 ? pagedVideos : cachedPool.videos.slice(0, limit);
      const items = chosen.map(v => {
        const videoId = v.id || v.videoId;
        return {
          id: { videoId },
          snippet: {
            title: decodeHtml(v.title || ''),
            channelTitle: decodeHtml(v.channel || v.author?.name || 'Unknown'),
            thumbnails: {
              medium: { url: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg` },
              default: { url: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg` }
            }
          }
        };
      });

      const nextOffset = (pageOffset > 0 ? pageOffset : 0) + chosen.length;
      const nextPageToken = nextOffset < cachedPool.videos.length || (cachedPool.videos.length >= 10 && nextOffset < 60)
        ? createPageToken(nextOffset)
        : null;

      metricsService.recordYouTube('scraper');
      const resultPayload = { items, nextPageToken };
      setCachedSearch(cacheKey, resultPayload);

      // Asynchronously persist chosen tracks to shared CachedSong collection
      setImmediate(() => {
        personalizedFeedService.bulkUpsertSongs(chosen).catch(() => {});
      });

      return resultPayload;
    }
  } catch (err) {
    console.error('[YouTube Search Notice]:', err.message);
  }

  // 3. MongoDB CachedSong fallback before static curated fallback
  if (mongoose.connection?.readyState === 1) {
    try {
      const safeRegex = new RegExp(queryStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').slice(0, 60), 'i');
      const dbDocs = await CachedSong.find({
        isCleanSingleSong: true,
        $or: [{ title: safeRegex }, { artist: safeRegex }, { genre: safeRegex }]
      })
        .sort({ playCount: -1 })
        .limit(limit)
        .lean()
        .maxTimeMS(1500);
      if (Array.isArray(dbDocs) && dbDocs.length > 0) {
        const items = dbDocs
          .filter(d => d?.videoId && !isVideoIdBlocked(d.videoId))
          .map(d => ({
            id: { videoId: d.videoId },
            snippet: {
              title: d.title,
              channelTitle: d.artist || d.channel || 'Unknown Artist',
              thumbnails: {
                medium: { url: d.thumbnail || `https://i.ytimg.com/vi/${d.videoId}/mqdefault.jpg` },
                default: { url: d.thumbnail || `https://i.ytimg.com/vi/${d.videoId}/mqdefault.jpg` }
              }
            }
          }));
        if (items.length > 0) {
          const resultPayload = { items, nextPageToken: null, source: 'db_cache' };
          setCachedSearch(cacheKey, resultPayload);
          return resultPayload;
        }
      }
    } catch (_) {}
  }

  // 4. Stale-while-revalidate fallback if upstream & DB yielded nothing
  const staleCached = getCachedSearch(cacheKey, queryStr, { allowStale: true });
  if (staleCached && Array.isArray(staleCached.items) && staleCached.items.length > 0) {
    return staleCached;
  }

  // 5. Resilient Curated Fallback if search scraper is rate-limited (e.g. 429) or empty
  const fallback = getCuratedFallback(queryStr);
  if (fallback) {
    const singleFallback = filterSingleSongs(fallback);
    const pool = singleFallback.length > 0 ? singleFallback : fallback;
    const pageOffset = parsePageTokenOffset(pageTokenStr);
    const pagedFallback = pool.slice(pageOffset, pageOffset + limit);
    const nextOffset = pageOffset + pagedFallback.length;
    const nextPageToken = nextOffset < pool.length ? createPageToken(nextOffset) : null;

    const chosen = (pagedFallback.length > 0 ? pagedFallback : pool.slice(0, limit)).map(t => ({
      id: { videoId: t.id },
      snippet: {
        title: t.title,
        channelTitle: t.channel,
        thumbnails: {
          medium: { url: t.thumbnail },
          default: { url: t.thumbnail }
        }
      }
    }));
    metricsService.recordYouTube('fallback');
    const resultPayload = { items: chosen, nextPageToken };
    setCachedSearch(cacheKey, resultPayload);
    return resultPayload;
  }

  return { items: [], nextPageToken: null };
  }; // end executeSearch

  const searchPromise = executeSearch();
  inFlightSearchRequests.set(cacheKey, searchPromise);
  try {
    const finalPayload = await searchPromise;
    return res.json(finalPayload);
  } finally {
    inFlightSearchRequests.delete(cacheKey);
  }
  } catch (outerErr) {
    console.error('[Search Route Error]:', outerErr?.message || outerErr);
    if (!res.headersSent) {
      const status = outerErr?.response?.status === 429 ? 429 : 503;
      return res.status(status).json({
        error: status === 429 ? 'Search rate limit reached. Please retry shortly.' : 'Search temporarily unavailable.',
        items: [],
        nextPageToken: null
      });
    }
  }
});

// Stream / Audio Proxy endpoint for Browser Caching & Offline Storage
// Serves binary audio stream for caching directly in IndexedDB / CacheStorage
// Implements resilient multi-provider fallbacks: @distube/ytdl-core direct formats,
// rotating public Piped instances, rotating public Invidious instances, and native ytdl download stream.

const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36';

const PIPED_INSTANCES = [
  'https://pipedapi.kavin.rocks',
  'https://api.piped.private.coffee',
  'https://piped-api.lunar.icu',
  'https://pipedapi.tokhmi.xyz',
  'https://pipedapi.moomoo.me',
  'https://api-piped.mha.fi',
  'https://pipedapi.smnz.de',
  'https://pipedapi.adminforge.de',
  'https://pipedapi.leptons.xyz',
  'https://pipedapi.r4fo.com'
];

const INVIDIOUS_INSTANCES = [
  'https://invidious.nerdvpn.de',
  'https://inv.nadeko.net',
  'https://invidious.jing.rocks',
  'https://invidious.slipfox.xyz',
  'https://invidious.private.coffee',
  'https://inv.tux.pizza',
  'https://invidious.protokolla.fi',
  'https://vid.puffyan.us',
  'https://inv.riverside.rocks'
];

// Helper 1: Stream directly from high-speed CDN audio formats resolved via @distube/ytdl-core
async function streamViaYtdlDirect(cleanId, res) {
  try {
    const videoUrl = `https://www.youtube.com/watch?v=${cleanId}`;
    const info = await ytdlInstance.getInfo(videoUrl, {
      requestOptions: {
        headers: {
          'User-Agent': BROWSER_UA,
          'Accept-Language': 'en-US,en;q=0.9'
        }
      }
    });

    const audioFormat = info.formats.find(f => f.hasAudio && !f.hasVideo && f.url && f.container === 'mp4') ||
                       info.formats.find(f => f.hasAudio && !f.hasVideo && f.url);

    if (!audioFormat || !audioFormat.url) {
      throw new Error('No direct audio format found in ytdl');
    }

    const audioRes = await fetch(audioFormat.url, {
      headers: {
        'User-Agent': BROWSER_UA,
        'Accept': '*/*'
      },
      signal: AbortSignal.timeout(15000)
    });

    if (!audioRes.ok || !audioRes.body) {
      throw new Error(`Ytdl direct format fetch failed with status ${audioRes.status}`);
    }

    const contentType = audioRes.headers.get('content-type') || (audioFormat.container === 'mp4' ? 'audio/mp4' : 'audio/webm');
    const contentLength = audioRes.headers.get('content-length');

    res.setHeader('Content-Type', contentType);
    if (contentLength) {
      res.setHeader('Content-Length', contentLength);
    }
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=604800');
    res.setHeader('X-Audio-Source', 'distube_ytdl_direct');

    const nodeStream = Readable.fromWeb(audioRes.body);
    nodeStream.pipe(res);
    return true;
  } catch (err) {
    console.warn(`[StreamCache:ytdl_direct] Fallback triggered for ${cleanId}:`, err.message);
    return false;
  }
}

// Helper 2: Stream audio via rotating public Piped API instances
async function streamViaPiped(cleanId, res) {
  for (const instance of PIPED_INSTANCES) {
    try {
      const apiUrl = `${instance}/streams/${cleanId}`;
      const apiRes = await fetch(apiUrl, {
        headers: {
          'User-Agent': BROWSER_UA,
          'Accept': 'application/json'
        },
        signal: AbortSignal.timeout(3500)
      });
      if (!apiRes.ok) continue;

      const data = await apiRes.json();
      const streams = Array.isArray(data.audioStreams) ? data.audioStreams : [];
      const best = streams.find(s => s.url && s.mimeType?.includes('audio/mp4')) ||
                   streams.find(s => s.url && s.mimeType?.includes('audio/')) ||
                   streams[0];

      if (!best || !best.url) continue;

      const audioRes = await fetch(best.url, {
        headers: {
          'User-Agent': BROWSER_UA,
          'Accept': '*/*'
        },
        signal: AbortSignal.timeout(15000)
      });

      if (!audioRes.ok || !audioRes.body) continue;

      res.setHeader('Content-Type', best.mimeType || 'audio/mp4');
      const len = audioRes.headers.get('content-length') || best.contentLength;
      if (len) res.setHeader('Content-Length', String(len));
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=604800');
      res.setHeader('X-Audio-Source', `piped:${instance}`);

      const nodeStream = Readable.fromWeb(audioRes.body);
      nodeStream.pipe(res);
      return true;
    } catch (_) {
      // Continue to next instance
    }
  }
  return false;
}

// Helper 3: Stream audio via rotating public Invidious API instances
async function streamViaInvidious(cleanId, res) {
  for (const instance of INVIDIOUS_INSTANCES) {
    try {
      const apiUrl = `${instance}/api/v1/videos/${cleanId}`;
      const apiRes = await fetch(apiUrl, {
        headers: {
          'User-Agent': BROWSER_UA,
          'Accept': 'application/json'
        },
        signal: AbortSignal.timeout(3500)
      });
      if (!apiRes.ok) continue;

      const data = await apiRes.json();
      const formats = Array.isArray(data.adaptiveFormats) ? data.adaptiveFormats : [];
      const audioFormat = formats.find(f => f.url && f.type?.startsWith('audio/mp4')) ||
                          formats.find(f => f.url && f.type?.startsWith('audio/'));

      let audioUrl = audioFormat?.url;
      let mimeType = audioFormat?.type || 'audio/mp4';

      if (!audioUrl) {
        audioUrl = `${instance}/latest_version?id=${cleanId}&itag=140`;
        mimeType = 'audio/mp4';
      }

      const audioRes = await fetch(audioUrl, {
        headers: {
          'User-Agent': BROWSER_UA,
          'Accept': '*/*'
        },
        signal: AbortSignal.timeout(15000)
      });

      if (!audioRes.ok || !audioRes.body) continue;

      res.setHeader('Content-Type', mimeType.split(';')[0]);
      const len = audioRes.headers.get('content-length');
      if (len) res.setHeader('Content-Length', len);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=604800');
      res.setHeader('X-Audio-Source', `invidious:${instance}`);

      const nodeStream = Readable.fromWeb(audioRes.body);
      nodeStream.pipe(res);
      return true;
    } catch (_) {
      // Continue to next instance
    }
  }
  return false;
}

// Helper 1: Native @distube/ytdl-core direct download stream (most reliable and fastest)
async function streamViaYtdlDownload(cleanId, res) {
  return new Promise((resolve) => {
    try {
      const videoUrl = `https://www.youtube.com/watch?v=${cleanId}`;
      const audioStream = ytdlInstance.download(videoUrl, {
        filter: f => f.hasAudio && !f.hasVideo,
        quality: 'lowestaudio',
        highWaterMark: 1 << 22
      });

      let headersSentLocally = false;

      audioStream.on('data', (chunk) => {
        if (!headersSentLocally && !res.headersSent) {
          headersSentLocally = true;
          res.setHeader('Content-Type', 'audio/mp4');
          res.setHeader('Accept-Ranges', 'bytes');
          res.setHeader('Cache-Control', 'public, max-age=604800');
          res.setHeader('X-Audio-Source', 'distube_ytdl_download');
        }
        res.write(chunk);
      });

      audioStream.on('end', () => {
        if (!res.writableEnded) res.end();
        resolve(true);
      });

      audioStream.on('error', (err) => {
        console.warn(`[StreamCache:ytdl_download] Stream error for ${cleanId}:`, err.message);
        if (!headersSentLocally && !res.headersSent) {
          resolve(false);
        } else {
          if (!res.writableEnded) res.end();
          resolve(true);
        }
      });
    } catch (err) {
      console.warn(`[StreamCache:ytdl_download] Init error for ${cleanId}:`, err.message);
      resolve(false);
    }
  });
}

app.get([
  '/api/audio-stream/:videoId',
  '/api/stream/cache/:videoId',
  '/api/stream/:videoId/audio',
  '/stream/cache/:videoId',
  '/audio-stream/:videoId'
], async (req, res) => {
  const { videoId } = req.params;
  const cleanId = (videoId || '').trim();

  // Explicit permissive CORS headers so offline audio fetching always works cross-origin
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');

  if (!cleanId) {
    return res.status(400).json({ error: 'videoId is required' });
  }

  // Security & Global Feature Control Enforcement
  try {
    const { cmsService } = await import('./services/cmsService.js');
    const downloadsEnabled = await cmsService.isDownloadsEnabled();
    if (!downloadsEnabled) {
      return res.status(403).json({
        error: 'Global download and offline audio caching is currently disabled by administrator.',
        featureDisabled: true
      });
    }
  } catch (_) {}

  // 0. Check verified licensed tracks first (instant guaranteed direct stream)
  try {
    const { getAuthorizedAudioBuffer } = await import('./services/offlineLicenseService.js');
    const authAudio = await getAuthorizedAudioBuffer(cleanId);
    if (authAudio && authAudio.buffer) {
      res.setHeader('Content-Type', authAudio.mimeType || 'audio/wav');
      res.setHeader('Content-Length', String(authAudio.buffer.length));
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=604800');
      res.setHeader('X-Audio-Source', 'authorized_offline_license');
      return res.status(200).end(authAudio.buffer);
    }
  } catch (_) {}

  // 1. Try native @distube/ytdl-core download stream (direct audio stream, fastest & most reliable)
  const ytdlDownloadSuccess = await streamViaYtdlDownload(cleanId, res);
  if (ytdlDownloadSuccess) return;

  // 2. Try @distube/ytdl-core direct format extraction with Chrome User-Agent
  const ytdlDirectSuccess = await streamViaYtdlDirect(cleanId, res);
  if (ytdlDirectSuccess) return;

  // 3. Try rotating public Piped API instances
  const pipedSuccess = await streamViaPiped(cleanId, res);
  if (pipedSuccess) return;

  // 4. Try rotating public Invidious API instances
  const invidiousSuccess = await streamViaInvidious(cleanId, res);
  if (invidiousSuccess) return;

  // Last resort structured JSON error (never hang past Render's request timeout)
  if (!res.headersSent) {
    console.warn(`[AudioStream] All providers failed for videoId=${cleanId}`);
    res.status(502).json({
      status: 502,
      code: 'STREAM_UNAVAILABLE',
      reason: 'All audio stream providers failed or were blocked by cloud IP restrictions.',
      error: 'Failed to stream real audio for track across all providers',
      videoId: cleanId
    });
  }
});

// Stream endpoint - safe placeholder, playback is handled client-side via YouTube IFrame API
app.get(['/api/stream/:videoId', '/stream/:videoId'], (req, res) => {
  res.status(200).json({
    status: 'ok',
    message: 'Stream playback handled client-side via YouTube IFrame API'
  });
});

// Dedicated Subtitle/Caption tracks endpoint with in-memory TTL caching.
// Note: Resets on Render process restart and warms lazily on subsequent requests.
const captionsCache = new Map();
const CAPTIONS_CACHE_TTL = 60 * 60 * 1000; // 1 hour

app.get(['/api/youtube/captions/:videoId', '/api/captions/:videoId'], async (req, res) => {
  const rawId = (req.params.videoId || '').toString().trim();
  const cleanId = rawId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  const langQuery = (req.query.lang || '').toString().trim().toLowerCase();

  if (!cleanId) {
    return res.status(400).json({ success: false, tracks: [], error: 'Valid videoId is required' });
  }

  const cacheKey = `${cleanId}_${langQuery || 'all'}`;
  const cached = captionsCache.get(cacheKey);
  if (cached && (Date.now() - cached.timestamp < CAPTIONS_CACHE_TTL)) {
    return res.json(cached.data);
  }

  try {
    const endpoint = 'https://www.youtube.com/youtubei/v1/player';
    const body = {
      context: {
        client: {
          clientName: 'ANDROID',
          clientVersion: '20.10.38',
          hl: 'en',
          gl: 'US'
        }
      },
      videoId: cleanId
    };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    clearTimeout(timeout);

    if (!response.ok) {
      return res.json({ success: true, tracks: [], lines: [] });
    }

    const data = await response.json();
    const rawTracks = data?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];

    const tracks = rawTracks.map(t => ({
      languageCode: t.languageCode,
      languageName: t.name?.runs?.[0]?.text || t.name?.simpleText || t.languageCode,
      isAutoGenerated: t.kind === 'asr',
      baseUrl: t.baseUrl
    }));

    // If specific language requested or user wants lines, fetch & parse subtitles
    let lines = [];
    if (langQuery && tracks.length > 0) {
      const selectedTrack = tracks.find(t => t.languageCode.toLowerCase() === langQuery || t.languageCode.toLowerCase().startsWith(langQuery)) || tracks[0];
      if (selectedTrack && selectedTrack.baseUrl) {
        try {
          const subController = new AbortController();
          const subTimeout = setTimeout(() => subController.abort(), 5000);
          const subRes = await fetch(selectedTrack.baseUrl, { signal: subController.signal });
          clearTimeout(subTimeout);
          if (subRes.ok) {
            const xml = await subRes.text();
            const pRegex = /<p\s+t="(\d+)"\s+d="(\d+)"[^>]*>([\s\S]*?)<\/p>/gi;
            let m;
            while ((m = pRegex.exec(xml)) !== null) {
              const startMs = parseInt(m[1], 10);
              const durMs = parseInt(m[2], 10);
              const rawText = m[3]
                .replace(/<[^>]+>/g, '')
                .replace(/&#39;/g, "'")
                .replace(/&quot;/g, '"')
                .replace(/&amp;/g, '&')
                .replace(/&lt;/g, '<')
                .replace(/&gt;/g, '>')
                .replace(/\s+/g, ' ')
                .trim();
              if (rawText) {
                lines.push({
                  start: startMs / 1000,
                  end: (startMs + durMs) / 1000,
                  text: rawText
                });
              }
            }
          }
        } catch (_) {}
      }
    }

    const payload = {
      success: true,
      videoId: cleanId,
      tracks: tracks.map(t => ({
        languageCode: t.languageCode,
        languageName: t.languageName,
        isAutoGenerated: t.isAutoGenerated
      })),
      lines
    };

    captionsCache.set(cacheKey, { data: payload, timestamp: Date.now() });
    return res.json(payload);
  } catch (err) {
    console.warn('[Captions Notice]:', err.message);
    return res.json({ success: true, tracks: [], lines: [] });
  }
});

// Dedicated 100+ Single-Song Shuffle Pool endpoint
let cachedShufflePool = [];
let lastShufflePoolFetch = 0;
const SHUFFLE_POOL_TTL = 30 * 60 * 1000; // 30 minutes

app.get(['/api/youtube/shuffle-pool', '/api/shuffle/pool', '/api/shuffle-pool'], async (req, res) => {
  try {
    const now = Date.now();
    if (cachedShufflePool.length >= 100 && (now - lastShufflePoolFetch < SHUFFLE_POOL_TTL)) {
      return res.json({
        total: cachedShufflePool.length,
        items: cachedShufflePool,
        source: 'cache'
      });
    }

    const seedQueries = [
      'arijit singh official song video',
      'shreya ghoshal romantic song official',
      'kishore kumar hit songs',
      'lata mangeshkar melody song',
      'kumar sanu 90s romantic song',
      'sonu nigam superhit song',
      'ar rahman official song video',
      'diljit dosanjh hit song official',
      'anuv jain acoustic song',
      'prateek kuhad official song',
      'udit narayan romantic song',
      'alka yagnik melody song',
      'mohit chauhan songs official',
      'kk romantic songs official',
      'atif aslam hit songs official'
    ];

    const accumulated = [...cachedShufflePool];
    const seen = new Set(accumulated.map(t => t.id || t.videoId));

    for (const query of seedQueries) {
      if (accumulated.length >= 120) break;
      try {
        const searchResult = await ytSearch({ query, page: 1 });
        const videos = searchResult?.videos || [];
        const singleSongs = filterSingleSongs(videos);
        for (const track of singleSongs) {
          if (!seen.has(track.id)) {
            seen.add(track.id);
            accumulated.push(track);
          }
          if (accumulated.length >= 120) break;
        }
      } catch (err) {
        console.warn('[Shuffle Pool Build Notice]:', err.message);
      }
    }

    if (accumulated.length > 0) {
      cachedShufflePool = accumulated;
      lastShufflePoolFetch = now;
    }

    return res.json({
      total: cachedShufflePool.length,
      items: cachedShufflePool,
      source: 'live'
    });
  } catch (err) {
    console.error('[Shuffle Pool Error]:', err.message);
    res.status(500).json({ error: 'Failed to generate shuffle pool', items: [] });
  }
});

// Global Express Error Handler ensuring CORS headers are always attached & errors logged
app.use((err, req, res, next) => {
  console.error('[Express Global Error]:', err.message);
  const ip = (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').toString().split(',')[0].trim();
  metricsService.recordError({
    method: req.method,
    path: req.originalUrl || req.url,
    status: err.status || 500,
    message: err.message,
    ip
  });

  const origin = req.headers.origin;
  if (origin && isOriginAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, X-Session-ID, X-Guest-ID, Accept, Origin');
    res.setHeader('Access-Control-Expose-Headers', 'Retry-After, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset');
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Payload too large to sync' });
  }
  const status = err.status || 500;
  const safeMessage = status < 500 && err.message ? err.message : 'Internal server error';
  return res.status(status).json({ error: safeMessage });
});

const PORT = process.env.PORT || 5000;
server.on('error', (err) => {
  console.error('[HTTP Server Error]:', err.message, err.stack);
});
server.on('close', () => {
  console.warn('[HTTP Server Notice]: Server closed');
});
server.listen(PORT, () => {
  console.log(`[AfterHours Backend] Server running on port ${PORT}`);
});
