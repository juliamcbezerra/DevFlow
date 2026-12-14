/// <reference types="vite/client" />
// SocketContext.tsx

import { createContext, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import { io, Socket } from 'socket.io-client';

interface SocketContextType {
  socket: Socket | null;
  isConnected: boolean;
}

const SocketContext = createContext<SocketContextType>({
  socket: null,
  isConnected: false,
});

export const useSocket = () => useContext(SocketContext);

export const SocketProvider = ({ children }: { children: ReactNode }) => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [token, setToken] = useState<string | null>(null);

  // 🔄 Monitora mudanças no localStorage
  useEffect(() => {
    const checkToken = () => {
      const storedToken = localStorage.getItem('@DevFlow:token');
      setToken(storedToken);
    };

    // Verifica imediatamente
    checkToken();

    // Escuta mudanças no localStorage e eventos customizados de login/logout
    window.addEventListener('storage', checkToken);
    window.addEventListener('userLoggedIn', checkToken);
    window.addEventListener('userLoggedOut', checkToken);

    return () => {
      window.removeEventListener('storage', checkToken);
      window.removeEventListener('userLoggedIn', checkToken);
      window.removeEventListener('userLoggedOut', checkToken);
    };
  }, []);

  // 🚀 Conecta quando tiver token
  useEffect(() => {
    if (!token) {
      setSocket(null);
      setIsConnected(false);
      return;
    }

    const newSocket = io(import.meta.env.VITE_SOCKET_URL, {
      transports: ['websocket'],
      auth: {
        token: token,
      },
    });

    newSocket.on('connect', () => {
      setIsConnected(true);
    });

    newSocket.on('disconnect', () => {
      setIsConnected(false);
    });

    newSocket.on('connect_error', (error) => {
      console.error('❌ [Socket] Erro na conexão:', error.message);
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
      setIsConnected(false);
    };
  }, [token]);

  const value = useMemo(() => ({ socket, isConnected }), [socket, isConnected]);

  return (
    <SocketContext.Provider value={value}>
      {children}
    </SocketContext.Provider>
  );
};