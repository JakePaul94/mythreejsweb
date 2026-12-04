import { useEffect, useState, useCallback } from "react";
import { socketService } from "../services/socket.service";
import { getHistoryMessages } from "../services/messageService"; // đổi theo code của bạn
import type { MessageDTO } from "../type/type";

const mergeMessages = (a: MessageDTO[], b: MessageDTO[]) => {
  const map = new Map<string, MessageDTO>();
  [...a, ...b].forEach((m) => map.set(m.id, m));
  return Array.from(map.values()).sort(
    (x, y) =>
      new Date(x.createdAt ?? 0).getTime() -
      new Date(y.createdAt ?? 0).getTime(),
  );
};

export const useChat = (roomId: string, active: boolean = true) => {
  const [messages, setMessages] = useState<MessageDTO[]>([]);
  const [connectionStatus, setConnectionStatus] = useState<
    "connected" | "disconnected"
  >("disconnected");

  useEffect(() => {
    if (!active || !roomId) return;

    const socketUrl =
      import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_API_URL;
    socketService.connect(socketUrl);
    const socket = socketService.socket;

    const syncMissed = async () => {
      try {
        const history = await getHistoryMessages(roomId);
        setMessages((prev) => mergeMessages(prev, history));
      } catch (e) {
        console.error("Tải lại tin nhắn thất bại:", e);
      }
    };

    const handleConnect = () => {
      setConnectionStatus("connected");
      socketService.emitJoinRoom(roomId);
      syncMissed(); // kéo tin bị lỡ lúc mất kết nối
    };

    const handleDisconnect = () => setConnectionStatus("disconnected");

    socket?.on("connect", handleConnect);
    socket?.on("disconnect", handleDisconnect);

    socketService.onNewMessage((msg) => {
      if (msg.roomId === roomId) {
        setMessages((prev) => mergeMessages(prev, [msg]));
      }
    });

    if (socket?.connected) handleConnect();

    // Tab hiện lại: nối lại nếu rớt, rồi đồng bộ tin
    const handleVisibility = () => {
      if (document.visibilityState !== "visible") return;
      const s = socketService.socket;
      if (s && !s.connected) s.connect();
      else syncMissed();
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      socket?.off("connect", handleConnect);
      socket?.off("disconnect", handleDisconnect);
      socketService.offAll();
      socketService.disconnect();
    };
  }, [active, roomId]);

  const sendMessage = useCallback(
    (content: string) => {
      if (content.trim() && roomId) {
        socketService.emitSendMessage({ roomId, content: content.trim() });
      }
    },
    [roomId],
  );

  return { messages, setMessages, connectionStatus, sendMessage };
};