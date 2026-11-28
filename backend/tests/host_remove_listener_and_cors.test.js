import assert from 'assert';
import mongoose from 'mongoose';
import { collaborativeRoomService } from '../services/collaborativeRoomService.js';

// Disable mongoose command buffering for tests running without active MongoDB connection
mongoose.set('bufferCommands', false);

async function runTestSuite() {
  console.log('--- Testing Host Listener Removal & Room Security ---');

  // 1. Create a test room
  const hostUser = {
    _id: 'host_user_123',
    userId: 'host_user_123',
    username: 'test_host',
    displayName: 'Test Host'
  };

  const room = await collaborativeRoomService.createRoom({
    name: 'Host Removal Test Room',
    description: 'Automated test suite room',
    user: hostUser,
    isPublic: true
  });

  assert(room && room.roomId, 'Room must be created with roomId');
  console.log('✓ Room created:', room.roomId);

  // 2. Add listener to room
  const listenerUser = {
    _id: 'listener_user_456',
    userId: 'listener_user_456',
    username: 'test_listener',
    displayName: 'Test Listener'
  };

  const joinedRoom = await collaborativeRoomService.joinRoom(room.roomId, listenerUser);
  const hasListener = joinedRoom.members.some(m => m.userId === listenerUser.userId);
  assert(hasListener, 'Listener must be in room members');
  console.log('✓ Listener joined successfully. Member count:', joinedRoom.members.length);

  // 3. Test non-host cannot remove listener
  let nonHostBlocked = false;
  try {
    const intruderUser = {
      _id: 'intruder_789',
      userId: 'intruder_789',
      username: 'intruder',
      displayName: 'Intruder'
    };
    await collaborativeRoomService.removeMember(room.roomId, listenerUser.userId, intruderUser);
  } catch (err) {
    nonHostBlocked = true;
    console.log('✓ Non-host was properly blocked from removing member:', err.message);
  }
  assert(nonHostBlocked, 'Non-host must not be allowed to remove members');

  // 4. Test host cannot remove oneself
  let selfRemovalBlocked = false;
  try {
    await collaborativeRoomService.removeMember(room.roomId, hostUser.userId, hostUser);
  } catch (err) {
    selfRemovalBlocked = true;
    console.log('✓ Host self-removal properly blocked:', err.message);
  }
  assert(selfRemovalBlocked, 'Host must not be allowed to remove themselves');

  // 5. Test host removing listener
  const kickResult = await collaborativeRoomService.removeMember(room.roomId, listenerUser.userId, hostUser);
  assert(kickResult.kickedUserId === listenerUser.userId, 'Kicked user ID must match target');
  const stillInMembers = kickResult.members.some(m => m.userId === listenerUser.userId);
  assert(!stillInMembers, 'Listener must be removed from room members list');
  console.log('✓ Host successfully removed listener. Updated member count:', kickResult.members.length);

  // 6. Test activity was logged
  const lastActivity = kickResult.room.activities[0];
  assert(lastActivity && lastActivity.type === 'member_left', 'Activity of type member_left must be created');
  console.log('✓ Member left activity recorded:', lastActivity.text);

  // 7. Test Express Route Logic (POST /api/rooms/:roomId/remove-member)
  console.log('\n--- Testing Route Handler & Socket Events ---');
  // Re-join listener for route test
  await collaborativeRoomService.joinRoom(room.roomId, listenerUser);

  let emittedEvents = [];
  const mockIo = {
    to: (roomChannel) => ({
      emit: (eventName, data) => {
        emittedEvents.push({ channel: roomChannel, eventName, data });
      }
    }),
    emit: (eventName, data) => {
      emittedEvents.push({ channel: 'global', eventName, data });
    }
  };

  // Import Express router
  const { default: roomRouter } = await import('../routes/rooms.js');

  // Helper to simulate request through router
  const simulateRoute = (method, path, body, user) => {
    return new Promise((resolve) => {
      const req = {
        method,
        url: path,
        baseUrl: '',
        originalUrl: path,
        params: { roomId: room.roomId },
        body: {
          ...body,
          requesterUser: user,
          user
        },
        user,
        headers: {},
        app: {
          get: (key) => (key === 'io' ? mockIo : null)
        }
      };
      const res = {
        statusCode: 200,
        status(code) { this.statusCode = code; return this; },
        json(data) { resolve({ status: this.statusCode, data }); },
        send(data) { resolve({ status: this.statusCode, data }); }
      };

      // Find route handler
      const layer = roomRouter.stack.find(s => s.route && s.route.path === '/:roomId/remove-member' && s.route.methods.post);
      assert(layer, 'POST /:roomId/remove-member route layer must exist');
      
      // Execute the route handlers in chain
      const handlers = layer.route.stack.map(s => s.handle);
      let idx = 0;
      const next = (err) => {
        if (err) return res.status(500).json({ error: err.message });
        const fn = handlers[idx++];
        if (fn) fn(req, res, next);
      };
      next();
    });
  };

  // A. Non-host request via route
  const forbiddenRes = await simulateRoute('POST', `/${room.roomId}/remove-member`, { targetUserId: listenerUser.userId }, { userId: 'intruder_999' });
  assert.strictEqual(forbiddenRes.status, 403, 'Route must return 403 for non-host');
  console.log('✓ Route properly returned 403 Forbidden for non-host caller');

  // B. Host self-removal via route
  const selfRemoveRes = await simulateRoute('POST', `/${room.roomId}/remove-member`, { targetUserId: hostUser.userId }, hostUser);
  assert.strictEqual(selfRemoveRes.status, 400, 'Route must return 400 when host attempts self-removal');
  console.log('✓ Route properly returned 400 for host self-removal');

  // C. Host removes listener via route
  emittedEvents = [];
  const successRes = await simulateRoute('POST', `/${room.roomId}/remove-member`, { targetUserId: listenerUser.userId }, hostUser);
  assert.strictEqual(successRes.status, 200, 'Route must return 200 on success');
  assert.strictEqual(successRes.data.success, true, 'Response must indicate success');
  console.log('✓ Route successfully processed host removal request');

  // Verify socket events
  const kickEvent = emittedEvents.find(e => e.eventName === 'room:member:kicked');
  assert(kickEvent, 'room:member:kicked socket event must be emitted');
  assert.strictEqual(kickEvent.data.targetUserId, listenerUser.userId);
  console.log('✓ room:member:kicked socket event emitted with targetUserId');

  const membersUpdatedEvent = emittedEvents.find(e => e.eventName === 'room:members:updated');
  assert(membersUpdatedEvent, 'room:members:updated socket event must be emitted');
  console.log('✓ room:members:updated socket event emitted to room channel');

  console.log('\n--- ALL ROOM LISTENER REMOVAL & ROUTE TESTS PASSED ---');
}

runTestSuite().catch(err => {
  console.error('Test suite failed:', err);
  process.exit(1);
});
