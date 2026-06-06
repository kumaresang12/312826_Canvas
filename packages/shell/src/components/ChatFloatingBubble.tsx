import aiStartersIcon from '@/icons/ai-starters-icon.svg';

interface ChatFloatingBubbleProps {
  onOpenChat: () => void;
}

/**
 * Minimized chat affordance: 48×48 asset includes circle gradient + sparkles (see ai-starters-icon.svg).
 */
const ChatFloatingBubble = ({ onOpenChat }: ChatFloatingBubbleProps) => {
  return (
    <button
      type="button"
      onClick={onOpenChat}
      aria-label="Open chat"
      className="fixed bottom-6 right-6 z-50 flex h-12 w-12 items-center justify-center rounded-full p-0 shadow-lg transition-all hover:shadow-xl hover:scale-105 bg-transparent border-0 cursor-pointer"
    >
      <img src={aiStartersIcon} alt="" width={48} height={48} className="h-12 w-12" />
    </button>
  );
};

export default ChatFloatingBubble;
