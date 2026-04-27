const socketIo = require('socket.io');

let io;
const onlineUsers = new Map();

const initSocket = (server) => {
  io = socketIo(server, {
    cors: { origin: '*' }
  });

  io.on('connection', (socket) => {
    socket.on('user_connected', (userData) => {
      onlineUsers.set(userData.id, {
        userId: userData.id,
        socketId: socket.id,
        username: userData.username,
        email: userData.email,
        lastSeen: new Date(),
        status: 'online'
      });
      io.emit('online_users_update', Array.from(onlineUsers.values()));
    });

    socket.on('disconnect', () => {
      let disconnectedUserId = null;
      for (const [userId, data] of onlineUsers.entries()) {
        if (data.socketId === socket.id) {
          disconnectedUserId = userId;
          data.status = 'offline';
          data.lastSeen = new Date();
          break;
        }
      }
      if (disconnectedUserId) {
        io.emit('online_users_update', Array.from(onlineUsers.values()));
      }
    });
  });
};

const getOnlineUsers = () => {
  return Array.from(onlineUsers.values());
};

module.exports = { initSocket, getOnlineUsers, onlineUsers };
