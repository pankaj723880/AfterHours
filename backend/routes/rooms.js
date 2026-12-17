import express from 'express';
import { collaborativeRoomService } from '../services/collaborativeRoomService.js';
import { authenticateToken, optionalAuth } from '../middleware/auth.js';
import { sendSafeError } from '../utils/errorResponder.js';

const router = express.Router();

// Helper to extract verified user ID from authenticated request
const getAuthenticatedUserId = (req) => {
  return req.user?._id?.toString?.() || req.user?.userId || null;
};

// GET /api/rooms - List active collaborative rooms (strict auth: require login)
router.get('/', authenticateToken, async (req, res) => {
  try {
    const userId = getAuthenticatedUserId(req);
    let rooms = [];
    if (req.query.scope === 'my') {
      rooms = await collaborativeRoomService.listUserRooms(userId, 50);
    } else {
      // Return active public rooms combined with user's joined/created active rooms, deduplicated by roomId
      const [publicRooms, userRooms] = await Promise.all([
        collaborativeRoomService.listRooms(50),
        collaborativeRoomService.listUserRooms(userId, 50)
      ]);
      const roomMap = new Map();
      const uidStr = String(userId || '').trim();
      for (const r of [...userRooms, ...publicRooms]) {
        const id = r.roomId || r.id;
        // Strictly exclude archived, deleted, or rooms deleted for this user from active rooms feed
        if (id && !roomMap.has(id)) {
          if (r.status === 'active' && !r.isArchived) {
            if (Array.isArray(r.deletedForUsers) && uidStr && r.deletedForUsers.includes(uidStr)) {
              continue;
            }
            roomMap.set(id, r);
          }
        }
      }
      rooms = Array.from(roomMap.values());
    }
    res.json({ success: true, rooms });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to list rooms', err, "RoomsRoute", { success: false });
  }
});

// GET /api/rooms/my - List rooms created or joined strictly by the authenticated user
router.get('/my', authenticateToken, async (req, res) => {
  try {
    const userId = getAuthenticatedUserId(req);
    const rooms = await collaborativeRoomService.listUserRooms(userId, 50);
    res.json({ success: true, rooms });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to list user rooms', err, "RoomsRoute", { success: false });
  }
});

// GET /api/rooms/left - List rooms previously left by the current authenticated user
router.get('/left', authenticateToken, async (req, res) => {
  try {
    const userId = getAuthenticatedUserId(req);
    const rooms = await collaborativeRoomService.listLeftRooms(userId, 50);
    res.json({ success: true, rooms });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to list left rooms', err, "RoomsRoute", { success: false });
  }
});

// GET /api/rooms/archived - List archived rooms created or joined by the current authenticated user
router.get('/archived', authenticateToken, async (req, res) => {
  try {
    const userId = getAuthenticatedUserId(req);
    const rooms = await collaborativeRoomService.listArchivedRooms(userId, 50);
    res.json({ success: true, rooms });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to list archived rooms', err, "RoomsRoute", { success: false });
  }
});

// GET /api/rooms/lookup/:code - Room preview lookup without joining (strictly returns preview info)
router.get('/lookup/:code', authenticateToken, async (req, res) => {
  try {
    const code = (req.params.code || '').trim();
    if (!code) {
      return res.status(400).json({ success: false, error: 'Room code or ID is required' });
    }
    const room = await collaborativeRoomService.getRoom(code, { includeArchived: true });
    if (!room) {
      return res.status(404).json({ success: false, error: 'Room not found or invalid room code' });
    }
    const userId = getAuthenticatedUserId(req);
    const uidStr = String(userId || '').trim();
    if (Array.isArray(room.deletedForUsers) && uidStr && room.deletedForUsers.includes(uidStr)) {
      return res.status(404).json({ success: false, error: 'Room not found or has been deleted' });
    }
    const isMember = (room.members || []).some(m => String(m.userId) === uidStr);
    const isHost = (String(room.createdBy?.userId || '') === uidStr);

    res.json({
      success: true,
      preview: {
        roomId: room.roomId,
        id: room.roomId,
        code: room.code,
        name: room.name,
        description: room.description || '',
        createdBy: room.createdBy,
        memberCount: (room.members || []).length,
        playlistsCount: (room.playlists || []).length,
        queueCount: (room.queue || []).length,
        currentSong: room.currentSong || null,
        isPlaying: Boolean(room.isPlaying),
        permissionMode: room.permissionMode || 'open_queue',
        isPublic: room.isPublic !== false,
        status: room.status || 'active',
        isArchived: Boolean(room.isArchived || room.status === 'archived'),
        isMember,
        isHost
      }
    });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to lookup room', err, "RoomsRoute", { success: false });
  }
});

// POST /api/rooms - Create a collaborative room (strictly requires authenticated user)
router.post('/', authenticateToken, async (req, res) => {
  try {
    const { name, description, isPublic } = req.body;
    const room = await collaborativeRoomService.createRoom({
      name,
      description,
      user: req.user,
      isPublic: isPublic !== false
    });
    res.status(201).json({ success: true, room });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to create room', err, "RoomsRoute", { success: false });
  }
});

// POST /api/rooms/join - Join a room by roomCode, roomId, or MongoDB _id (strictly requires authenticated user)
router.post('/join', authenticateToken, async (req, res) => {
  try {
    const roomCode = (req.body?.roomCode || req.body?.code || req.body?.roomId || req.body?.id || '').toString().trim();
    if (!roomCode) {
      return res.status(400).json({ ok: false, success: false, error: 'Room code or Room ID is required' });
    }

    const room = await collaborativeRoomService.joinRoom(roomCode, req.user);
    if (!room) {
      return res.status(404).json({ ok: false, success: false, error: 'Room not found' });
    }
    res.json({ ok: true, success: true, room });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to join room', err, "RoomsRoute", { success: false });
  }
});

// GET /api/rooms/:roomId - Get full room details & playlists (optional authentication for guests)
router.get('/:roomId', optionalAuth, async (req, res) => {
  try {
    const room = await collaborativeRoomService.getRoom(req.params.roomId);
    if (!room) {
      return res.status(404).json({ success: false, error: 'Room not found' });
    }
    res.json({ success: true, room });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to retrieve room', err, "RoomsRoute", { success: false });
  }
});

// POST /api/rooms/:roomId/leave - Leave a room (handles authenticated user or request body user)
router.post('/:roomId/leave', optionalAuth, async (req, res) => {
  try {
    const user = req.user || req.body?.user || {
      userId: req.body?.userId || req.headers['x-guest-id'] || req.headers['x-session-id']
    };
    const result = await collaborativeRoomService.leaveRoom(req.params.roomId, user);
    if (!result) {
      return res.status(404).json({ success: false, error: 'Room not found' });
    }

    const io = req.app.get('io');
    if (io && result.room) {
      io.to(`room_${result.room.roomId}`).emit('room:members:updated', {
        roomId: result.room.roomId,
        members: result.members,
        createdBy: result.room.createdBy
      });
      io.to(`room_${result.room.roomId}`).emit('room:activities:updated', {
        roomId: result.room.roomId,
        activities: result.room.activities
      });
      io.to(`room_${result.room.roomId}`).emit('room:host:changed', {
        roomId: result.room.roomId,
        createdBy: result.room.createdBy,
        hostUserId: result.room.createdBy?.userId
      });
      io.emit('room:updated', {
        roomId: result.room.roomId,
        status: result.room.status,
        memberCount: result.members.length,
        createdBy: result.room.createdBy
      });
    }

    res.json({ success: true, ...result });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to leave room', err, "RoomsRoute", { success: false });
  }
});

// POST /api/rooms/:roomId/join - Join a room
router.post('/:roomId/join', optionalAuth, async (req, res) => {
  try {
    const room = await collaborativeRoomService.joinRoom(req.params.roomId, req.user || req.body?.user);
    if (!room) {
      return res.status(404).json({ success: false, error: 'Room not found' });
    }
    res.json({ success: true, room });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to join room', err, "RoomsRoute", { success: false });
  }
});

// POST /api/rooms/:roomId/playlists - Create or import a playlist inside a room
router.post('/:roomId/playlists', optionalAuth, async (req, res) => {
  try {
    const { name, description, songs } = req.body;
    const { playlist, room } = await collaborativeRoomService.createPlaylist(req.params.roomId, {
      name,
      description,
      user: req.user || req.body?.user,
      songs: Array.isArray(songs) ? songs : []
    });

    const io = req.app.get('io');
    if (io) {
      io.to(`room_${room.roomId}`).emit('room:playlist:updated', {
        roomId: room.roomId,
        playlists: room.playlists,
        type: 'playlist_created',
        playlist
      });
    }

    res.json({ success: true, playlist, playlists: room.playlists });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to create playlist in room', err, "RoomsRoute", { success: false });
  }
});

// POST /api/rooms/:roomId/songs - Universal endpoint to add a song to a room (auto-targets existing playlist or creates default, enqueues to queue, and broadcasts)
router.post('/:roomId/songs', optionalAuth, async (req, res) => {
  try {
    const { song, playlistId } = req.body;
    const user = req.user || req.body?.user;
    if (!song) {
      return res.status(400).json({ success: false, error: 'Song object is required' });
    }

    const room = await collaborativeRoomService.getRoom(req.params.roomId);
    if (!room) {
      return res.status(404).json({ success: false, error: 'Room not found' });
    }

    // Permission and membership validation
    const uid = user?._id?.toString?.() || user?.userId || 'guest';
    const isHost = room.createdBy?.userId === uid;
    const isCoHost = (room.members || []).some(m => String(m.userId) === uid && (m.role === 'co-host' || m.role === 'dj'));
    const isMember = (room.members || []).some(m => String(m.userId) === uid);

    if (room.isPublic === false && !isHost && !isCoHost && !isMember) {
      return res.status(403).json({
        success: false,
        error: 'You must join this room before adding songs to it'
      });
    }

    if (room.permissionMode === 'host_only' && !isHost && !isCoHost) {
      return res.status(403).json({
        success: false,
        error: 'Only room host and co-hosts can add tracks in this room'
      });
    }

    collaborativeRoomService.normalizeRoomState(room);

    // Identify target playlist: requested playlistId, or first existing playlist, or create default playlist
    let targetPlaylist = null;
    if (playlistId && playlistId !== 'default') {
      targetPlaylist = (room.playlists || []).find(p => p.id === playlistId);
    }
    if (!targetPlaylist && room.playlists && room.playlists.length > 0) {
      targetPlaylist = room.playlists[0];
    }
    if (!targetPlaylist) {
      const created = await collaborativeRoomService.createPlaylist(room.roomId, {
        name: `${room.name || 'Room'} Tracks`,
        description: 'Collaborative room playlist',
        user
      });
      targetPlaylist = created.playlist;
    }

    const result = await collaborativeRoomService.addSongToPlaylist(
      room.roomId,
      targetPlaylist.id,
      song,
      user
    );

    // Also enqueue track into room queue if permission allows
    let queueResult = null;
    try {
      if (room.permissionMode !== 'host_only' || isHost || isCoHost) {
        queueResult = await collaborativeRoomService.addQueueTrack(room.roomId, { track: song, user }).catch(() => null);
      }
    } catch (_) {}

    const io = req.app.get('io');
    if (io && result.room) {
      io.to(`room_${result.room.roomId}`).emit('room:playlist:updated', {
        roomId: result.room.roomId,
        playlists: result.room.playlists,
        type: 'song_added',
        playlistId: targetPlaylist.id,
        song: result.song
      });
      io.to(`room_${result.room.roomId}`).emit('room:activities:updated', {
        roomId: result.room.roomId,
        activities: result.room.activities
      });
      if (queueResult?.queue) {
        io.to(`room_${result.room.roomId}`).emit('room:queue:updated', {
          roomId: result.room.roomId,
          queue: queueResult.queue
        });
      }
    }

    if (result.alreadyExists) {
      return res.status(200).json({
        success: true,
        alreadyExists: true,
        message: `"${song.title || 'Track'}" is already in Room "${room.name || 'Room'}"`,
        playlists: result.room.playlists,
        playlist: targetPlaylist,
        queue: queueResult?.queue || result.room.queue
      });
    }

    return res.status(200).json({
      success: true,
      alreadyExists: false,
      message: `Added "${song.title || 'Track'}" to Room "${room.name || 'Room'}"`,
      playlists: result.room.playlists,
      playlist: result.playlist,
      song: result.song,
      queue: queueResult?.queue || result.room.queue
    });
  } catch (err) {
    return sendSafeError(res, 500, 'Failed to add song to room', err, "RoomsRoute", { success: false });
  }
});

// POST /api/rooms/:roomId/queue - Add a song to the collaborative room queue
router.post('/:roomId/queue', optionalAuth, async (req, res) => {
  try {
    const { track, song } = req.body;
    const songToAdd = track || song;
    const user = req.user || req.body?.user;
    if (!songToAdd) {
      return res.status(400).json({ success: false, error: 'Track/song object is required' });
    }
    const result = await collaborativeRoomService.addQueueTrack(req.params.roomId, { track: songToAdd, user });
    const io = req.app.get('io');
    if (io) {
      io.to(`room_${req.params.roomId}`).emit('room:queue:updated', {
        roomId: req.params.roomId,
        queue: result.queue
      });
      io.to(`room_${req.params.roomId}`).emit('room:activities:updated', {
        roomId: req.params.roomId,
        activities: result.room.activities
      });
    }
    res.json({ success: true, queue: result.queue, queueItem: result.queueItem });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/rooms/:roomId/playlists/:playlistId/songs - Add a song to a room playlist
router.post('/:roomId/playlists/:playlistId/songs', optionalAuth, async (req, res) => {
  try {
    const { song } = req.body;
    const result = await collaborativeRoomService.addSongToPlaylist(
      req.params.roomId,
      req.params.playlistId,
      song,
      req.user || req.body?.user
    );

    if (result.alreadyExists) {
      return res.status(200).json({
        success: true,
        alreadyExists: true,
        message: 'Song is already in this room playlist',
        playlist: result.playlist,
        playlists: result.room?.playlists
      });
    }

    const io = req.app.get('io');
    if (io && result.room) {
      io.to(`room_${result.room.roomId}`).emit('room:playlist:updated', {
        roomId: result.room.roomId,
        playlists: result.room.playlists,
        type: 'song_added',
        playlistId: req.params.playlistId,
        song: result.song
      });
    }

    res.json({
      success: true,
      message: 'Song added to room playlist',
      playlist: result.playlist,
      song: result.song,
      playlists: result.room.playlists
    });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to add song to room playlist', err, "RoomsRoute", { success: false });
  }
});

// DELETE /api/rooms/:roomId/playlists/:playlistId - Delete an entire room playlist
router.delete("/:roomId/playlists/:playlistId", optionalAuth, async (req, res) => {
  try {
    const result = await collaborativeRoomService.deletePlaylist(
      req.params.roomId,
      req.params.playlistId,
      req.user
    );

    const io = req.app.get("io");
    if (io) {
      io.to(`room_${result.room.roomId}`).emit("room:playlist:updated", {
        roomId: result.room.roomId,
        playlists: result.playlists,
        type: "playlist_deleted",
        playlistId: req.params.playlistId
      });
      io.to(`room_${result.room.roomId}`).emit("room:activities:updated", {
        roomId: result.room.roomId,
        activities: result.room.activities
      });
    }

    res.json({ success: true, playlistId: req.params.playlistId, playlists: result.playlists });
  } catch (err) {
    sendSafeError(res, 500, "Failed to delete room playlist", err, "RoomsRoute", { success: false });
  }
});

// DELETE /api/rooms/:roomId/playlists/:playlistId/songs/:songId - Remove song
router.delete('/:roomId/playlists/:playlistId/songs/:songId', optionalAuth, async (req, res) => {
  try {
    const { playlist, room } = await collaborativeRoomService.removeSongFromPlaylist(
      req.params.roomId,
      req.params.playlistId,
      req.params.songId
    );

    const io = req.app.get('io');
    if (io) {
      io.to(`room_${room.roomId}`).emit('room:playlist:updated', {
        roomId: room.roomId,
        playlists: room.playlists,
        type: 'song_removed',
        playlistId: req.params.playlistId,
        songId: req.params.songId
      });
    }

    res.json({ success: true, playlist, playlists: room.playlists });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to remove song', err, "RoomsRoute", { success: false });
  }
});

// PUT /api/rooms/:roomId/playlists/:playlistId/reorder - Reorder songs
router.put('/:roomId/playlists/:playlistId/reorder', optionalAuth, async (req, res) => {
  try {
    const { songs } = req.body;
    const { playlist, room } = await collaborativeRoomService.reorderPlaylistSongs(
      req.params.roomId,
      req.params.playlistId,
      songs
    );

    const io = req.app.get('io');
    if (io) {
      io.to(`room_${room.roomId}`).emit('room:playlist:updated', {
        roomId: room.roomId,
        playlists: room.playlists,
        type: 'reordered',
        playlistId: req.params.playlistId
      });
    }

    res.json({ success: true, playlist, playlists: room.playlists });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to reorder playlist', err, "RoomsRoute", { success: false });
  }
});

// POST /api/rooms/:roomId/playlists/:playlistId/songs/:songId/vote - Toggle song vote
router.post('/:roomId/playlists/:playlistId/songs/:songId/vote', optionalAuth, async (req, res) => {
  try {
    const userId = req.user?._id?.toString?.() || req.user?.userId || req.body?.userId || 'guest';
    const result = await collaborativeRoomService.toggleSongVote(
      req.params.roomId,
      req.params.playlistId,
      req.params.songId,
      userId
    );

    const io = req.app.get('io');
    if (io && result.room) {
      io.to(`room_${result.room.roomId}`).emit('room:playlist:updated', {
        roomId: result.room.roomId,
        playlists: result.room.playlists,
        type: 'song_voted',
        playlistId: req.params.playlistId,
        songId: req.params.songId,
        votes: result.votes
      });
    }

    res.json({ success: true, ...result });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to vote', err, "RoomsRoute", { success: false });
  }
});

// POST /api/rooms/:roomId/chat - Send chat message
router.post('/:roomId/chat', optionalAuth, async (req, res) => {
  try {
    const { text, clientId, messageId } = req.body;
    const user = req.user || req.body?.user;
    const result = await collaborativeRoomService.addChatMessage(req.params.roomId, { text, user, clientId, messageId });

    const io = req.app.get('io');
    if (io && result.room) {
      io.to(`room_${result.room.roomId}`).emit('room:chat:message', {
        roomId: result.room.roomId,
        message: result.message
      });
    }

    res.json({ success: true, ...result });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to send chat', err, "RoomsRoute", { success: false });
  }
});

// PUT /api/rooms/:roomId/members/:targetUserId/role - Change member role
router.put('/:roomId/members/:targetUserId/role', optionalAuth, async (req, res) => {
  try {
    const { role } = req.body;
    const user = req.user || req.body?.requesterUser;
    const result = await collaborativeRoomService.updateMemberRole(req.params.roomId, req.params.targetUserId, role, user);

    const io = req.app.get('io');
    if (io && result.room) {
      io.to(`room_${result.room.roomId}`).emit('room:members:updated', {
        roomId: result.room.roomId,
        members: result.members
      });
    }

    res.json({ success: true, ...result });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to update member role', err, "RoomsRoute", { success: false });
  }
});

// POST /api/rooms/:roomId/remove-member - Remove member (host only)
router.post('/:roomId/remove-member', optionalAuth, async (req, res) => {
  try {
    const { roomId } = req.params;
    const targetUserId = req.body?.targetUserId || req.body?.userId;
    const user = req.user || req.body?.requesterUser || req.body?.user || {
      userId: req.body?.requesterUserId || req.headers['x-guest-id'] || req.headers['x-session-id']
    };

    if (!targetUserId) {
      return res.status(400).json({ success: false, error: 'Target user ID is required' });
    }

    const room = await collaborativeRoomService.getRoom(roomId);
    if (!room) {
      return res.status(404).json({ success: false, error: 'Room not found' });
    }

    const requesterId = String(user?._id || user?.userId || user?.id || '').trim();
    const hostId = String(room.createdBy?.userId || '').trim();
    const requesterMember = (room.members || []).find(m => String(m.userId || '').trim() === requesterId);
    const isHost = (hostId && requesterId && hostId === requesterId) ||
                   (requesterMember && collaborativeRoomService.normalizeRole(requesterMember.role) === 'host');

    if (!isHost) {
      return res.status(403).json({ success: false, error: 'Only the room Host can remove members' });
    }

    if (String(targetUserId).trim() === requesterId) {
      return res.status(400).json({ success: false, error: 'Host cannot remove oneself from the room' });
    }

    const result = await collaborativeRoomService.removeMember(roomId, targetUserId, user);

    const io = req.app.get('io');
    if (io && result.room) {
      io.to(`room_${result.room.roomId}`).emit('room:member:kicked', {
        roomId: result.room.roomId,
        userId: targetUserId,
        targetUserId: targetUserId
      });
      io.to(`room_${result.room.roomId}`).emit('room:members:updated', {
        roomId: result.room.roomId,
        members: result.members,
        createdBy: result.room.createdBy
      });
      io.to(`room_${result.room.roomId}`).emit('room:activities:updated', {
        roomId: result.room.roomId,
        activities: result.room.activities
      });
      io.emit('room:updated', {
        roomId: result.room.roomId,
        status: result.room.status,
        memberCount: result.members.length,
        createdBy: result.room.createdBy
      });
    }

    res.json({ success: true, ...result });
  } catch (err) {
    const status = err.message?.includes('Only Host') ? 403 : (err.message?.includes('Cannot') || err.message?.includes('not found') ? 400 : 500);
    res.status(status).json({ success: false, error: err.message || 'Failed to remove member' });
  }
});

// DELETE /api/rooms/:roomId/members/:targetUserId - Remove member
router.delete('/:roomId/members/:targetUserId', optionalAuth, async (req, res) => {
  try {
    const user = req.user || req.body?.requesterUser;
    const result = await collaborativeRoomService.removeMember(req.params.roomId, req.params.targetUserId, user);

    const io = req.app.get('io');
    if (io && result.room) {
      io.to(`room_${result.room.roomId}`).emit('room:member:kicked', {
        roomId: result.room.roomId,
        userId: req.params.targetUserId,
        targetUserId: req.params.targetUserId
      });
      io.to(`room_${result.room.roomId}`).emit('room:members:updated', {
        roomId: result.room.roomId,
        members: result.members,
        createdBy: result.room.createdBy
      });
      io.to(`room_${result.room.roomId}`).emit('room:activities:updated', {
        roomId: result.room.roomId,
        activities: result.room.activities
      });
      io.emit('room:updated', {
        roomId: result.room.roomId,
        status: result.room.status,
        memberCount: result.members.length,
        createdBy: result.room.createdBy
      });
    }

    res.json({ success: true, ...result });
  } catch (err) {
    const status = err.message?.includes('Only Host') ? 403 : (err.message?.includes('Cannot') || err.message?.includes('not found') ? 400 : 500);
    res.status(status).json({ success: false, error: 'Failed to remove member: ' + err.message });
  }
});

// PUT /api/rooms/:roomId/privacy - Update room privacy
router.put('/:roomId/privacy', optionalAuth, async (req, res) => {
  try {
    const { isPublic } = req.body;
    const user = req.user || req.body?.user;
    const result = await collaborativeRoomService.updateRoomPrivacy(req.params.roomId, isPublic, user);

    const io = req.app.get('io');
    if (io && result.room) {
      io.to(`room_${result.room.roomId}`).emit('room:privacy:updated', {
        roomId: result.room.roomId,
        isPublic: result.isPublic
      });
    }

    res.json({ success: true, ...result });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to update privacy', err, "RoomsRoute", { success: false });
  }
});

// POST /api/rooms/:roomId/invite/regenerate - Regenerate room code
router.post('/:roomId/invite/regenerate', optionalAuth, async (req, res) => {
  try {
    const user = req.user || req.body?.user;
    const result = await collaborativeRoomService.regenerateInviteCode(req.params.roomId, user);

    const io = req.app.get('io');
    if (io && result.room) {
      io.to(`room_${result.room.roomId}`).emit('room:code:updated', {
        roomId: result.room.roomId,
        code: result.code
      });
      io.to(`room_${result.room.roomId}`).emit('room:invite:updated', {
        roomId: result.room.roomId,
        code: result.code
      });
      io.to(`room_${result.room.roomId}`).emit('room:activities:updated', {
        roomId: result.room.roomId,
        activities: result.room.activities
      });
    }

    res.json({ success: true, ...result });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to regenerate code', err, "RoomsRoute", { success: false });
  }
});

// PATCH /api/rooms/:roomId/archive - Archive or unarchive (restore) room
router.patch('/:roomId/archive', authenticateToken, async (req, res) => {
  try {
    const shouldArchive = req.body?.isArchived !== false && req.body?.action !== 'restore' && req.body?.action !== 'unarchive';
    const result = await collaborativeRoomService.toggleArchiveRoom(req.params.roomId, shouldArchive, req.user);

    const io = req.app.get('io');
    if (io && result.room) {
      io.to(`room_${result.room.roomId}`).emit('room:archived', {
        roomId: result.room.roomId,
        isArchived: result.isArchived,
        status: result.status,
        archivedAt: result.archivedAt,
        archivedBy: result.archivedBy
      });
      io.to(`room_${result.room.roomId}`).emit('room:activities:updated', {
        roomId: result.room.roomId,
        activities: result.room.activities
      });
      // Global broadcast so active room views can refresh lists
      io.emit('room:status:updated', {
        roomId: result.room.roomId,
        isArchived: result.isArchived,
        status: result.status
      });
    }

    res.json({ success: true, ...result });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to archive/restore room', err, "RoomsRoute", { success: false });
  }
});

// DELETE /api/rooms/:roomId - Permanently delete room (strictly authorized Host only)
router.delete('/:roomId', authenticateToken, async (req, res) => {
  try {
    const result = await collaborativeRoomService.deleteRoomPermanently(req.params.roomId, req.user);

    const io = req.app.get('io');
    if (io) {
      io.to(`room_${req.params.roomId}`).emit('room:deleted', {
        roomId: req.params.roomId,
        deleted: true
      });
      io.emit('room:deleted', {
        roomId: req.params.roomId,
        deleted: true
      });
    }

    res.json({ success: true, ...result });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to delete room', err, "RoomsRoute", { success: false });
  }
});

// DELETE /api/rooms/:roomId/left - Direct deletion of left room (deletes room if host, or clears left membership)
router.delete('/:roomId/left', authenticateToken, async (req, res) => {
  try {
    const result = await collaborativeRoomService.deleteLeftRoomForUser(req.params.roomId, req.user);

    const io = req.app.get('io');
    if (io) {
      if (result.deleted) {
        io.to(`room_${req.params.roomId}`).emit('room:deleted', {
          roomId: req.params.roomId,
          deleted: true
        });
        io.emit('room:deleted', {
          roomId: req.params.roomId,
          deleted: true
        });
      } else {
        io.to(`room_${req.params.roomId}`).emit('room:member:removed', {
          roomId: req.params.roomId,
          userId: req.user?._id?.toString?.() || req.user?.userId
        });
      }
    }

    res.json({ success: true, ...result });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to delete left room', err, "RoomsRoute", { success: false });
  }
});

// POST /api/rooms/purge - Admin / cleanup endpoint to purge rooms by name pattern (e.g. "Devil")
router.post('/purge', authenticateToken, async (req, res) => {
  try {
    const { namePattern } = req.body;
    if (!namePattern) {
      return res.status(400).json({ success: false, error: 'namePattern is required' });
    }
    const result = await collaborativeRoomService.purgeRoomsByName(namePattern);
    const io = req.app.get('io');
    if (io && result.purgedIds?.length > 0) {
      for (const pId of result.purgedIds) {
        io.to(`room_${pId}`).emit('room:deleted', { roomId: pId, deleted: true });
        io.emit('room:deleted', { roomId: pId, deleted: true });
      }
    }
    res.json({ success: true, ...result });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to purge rooms', err, "RoomsRoute", { success: false });
  }
});

// POST /api/rooms/:roomId/archive - Legacy support for archive/delete
router.post('/:roomId/archive', authenticateToken, async (req, res) => {
  try {
    const { action } = req.body;
    if (action === 'delete') {
      const result = await collaborativeRoomService.deleteRoomPermanently(req.params.roomId, req.user);
      const io = req.app.get('io');
      if (io) {
        io.to(`room_${req.params.roomId}`).emit('room:deleted', { roomId: req.params.roomId, deleted: true });
        io.emit('room:deleted', { roomId: req.params.roomId, deleted: true });
      }
      return res.json({ success: true, ...result });
    }

    const shouldArchive = action !== 'restore' && action !== 'unarchive';
    const result = await collaborativeRoomService.toggleArchiveRoom(req.params.roomId, shouldArchive, req.user);
    const io = req.app.get('io');
    if (io && result.room) {
      io.to(`room_${result.room.roomId}`).emit('room:archived', {
        roomId: result.room.roomId,
        isArchived: result.isArchived,
        status: result.status
      });
      io.emit('room:status:updated', {
        roomId: result.room.roomId,
        isArchived: result.isArchived,
        status: result.status
      });
    }

    res.json({ success: true, ...result });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to archive room', err, "RoomsRoute", { success: false });
  }
});

// POST /api/rooms/:roomId/join-request - Request to re-join room
router.post('/:roomId/join-request', authenticateToken, async (req, res) => {
  try {
    const user = req.user;
    const mergedUser = {
      userId: user._id.toString(),
      name: user.displayName || user.username || 'Listener',
      email: user.email || ''
    };

    const result = await collaborativeRoomService.requestToJoin(req.params.roomId, mergedUser);
    const io = req.app.get('io');
    if (io && result.room) {
      // Broadcast to room workspace (for the host) and host's specific notifications
      io.to(`room_${result.room.roomId}`).emit('room:join:request', {
        roomId: result.room.roomId,
        request: result.request,
        joinRequests: result.room.joinRequests
      });
      io.to(`room_${result.room.roomId}`).emit('room:activities:updated', {
        roomId: result.room.roomId,
        activities: result.room.activities
      });
    }

    res.json({ success: true, ...result });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to submit join request', err, "RoomsRoute", { success: false });
  }
});

// POST /api/rooms/:roomId/join-requests/approve - Host approves a re-join request
router.post('/:roomId/join-requests/approve', authenticateToken, async (req, res) => {
  try {
    const { targetUserId } = req.body;
    if (!targetUserId) {
      return res.status(400).json({ success: false, error: 'targetUserId is required' });
    }
    const requester = req.user;
    const result = await collaborativeRoomService.approveJoinRequest(req.params.roomId, targetUserId, requester);

    const io = req.app.get('io');
    if (io && result.room) {
      io.to(`room_${result.room.roomId}`).emit('room:join:approved', {
        roomId: result.room.roomId,
        userId: result.approvedUserId,
        member: result.member,
        members: result.members,
        joinRequests: result.joinRequests
      });
      io.to(`room_${result.room.roomId}`).emit('room:members:updated', {
        roomId: result.room.roomId,
        members: result.members
      });
      io.to(`room_${result.room.roomId}`).emit('room:activities:updated', {
        roomId: result.room.roomId,
        activities: result.room.activities
      });
      // Global broadcast so user's client outside the room socket room receives it
      io.emit('room:join:approved', {
        roomId: result.room.roomId,
        userId: result.approvedUserId,
        room: result.room
      });
    }

    res.json({ success: true, ...result });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to approve join request', err, "RoomsRoute", { success: false });
  }
});

// POST /api/rooms/:roomId/join-requests/reject - Host rejects a re-join request
router.post('/:roomId/join-requests/reject', authenticateToken, async (req, res) => {
  try {
    const { targetUserId } = req.body;
    if (!targetUserId) {
      return res.status(400).json({ success: false, error: 'targetUserId is required' });
    }
    const requester = req.user;
    const result = await collaborativeRoomService.rejectJoinRequest(req.params.roomId, targetUserId, requester);

    const io = req.app.get('io');
    if (io && result.room) {
      io.to(`room_${result.room.roomId}`).emit('room:join:rejected', {
        roomId: result.room.roomId,
        userId: result.rejectedUserId,
        joinRequests: result.joinRequests
      });
      io.emit('room:join:rejected', {
        roomId: result.room.roomId,
        userId: result.rejectedUserId
      });
    }

    res.json({ success: true, ...result });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to reject join request', err, "RoomsRoute", { success: false });
  }
});

// GET /api/rooms/:roomId/playback-state - Fetch current live room playback state (with elapsed timestamp)
router.get('/:roomId/playback-state', optionalAuth, async (req, res) => {
  try {
    const state = await collaborativeRoomService.getCurrentPlaybackState(req.params.roomId);
    if (!state) {
      return res.status(404).json({ success: false, error: 'Room not found or no playback state' });
    }
    res.json({ success: true, playbackState: state });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to get playback state', err, "RoomsRoute", { success: false });
  }
});

// GET /api/rooms/:roomId/playback-state - Fetch current live room playback state (with elapsed timestamp)
router.get('/:roomId/playback-state', optionalAuth, async (req, res) => {
  try {
    const state = await collaborativeRoomService.getCurrentPlaybackState(req.params.roomId);
    if (!state) {
      return res.status(404).json({ success: false, error: 'Room not found or no playback state' });
    }
    res.json({ success: true, playbackState: state });
  } catch (err) {
    sendSafeError(res, 500, 'Failed to get playback state', err, "RoomsRoute", { success: false });
  }
});

export default router;
