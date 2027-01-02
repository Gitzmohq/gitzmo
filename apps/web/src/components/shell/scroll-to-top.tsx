import { ArrowUp } from "lucide-react";
import { useEffect, useState } from "react";

const SHOW_AFTER_PX = 320;

/**
 * Fixed control that appears after the main app column scrolls down.
 */
export function ScrollToTopButton(props: { targetId?: string }) {
  const targetId = props.targetId ?? "main";
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const target = document.getElementById(targetId);
    if (!target) return;

    const onScroll = () => {
      setVisible(target.scrollTop > SHOW_AFTER_PX);
    };
    onScroll();
    target.addEventListener("scroll", onScroll, { passive: true });
    return () => target.removeEventListener("scroll", onScroll);
  }, [targetId]);

  if (!visible) return null;

  return (
    <button
      type="button"
      className="gz-icon-button gz-scroll-to-top"
      aria-label="Scroll to top"
      title="Scroll to top"
      onClick={() => {
        const target = document.getElementById(targetId);
        target?.scrollTo({ top: 0, behavior: "smooth" });
      }}
    >
      <ArrowUp size={16} aria-hidden="true" />
    </button>
  );
}
