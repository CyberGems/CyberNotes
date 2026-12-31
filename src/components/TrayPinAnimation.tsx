import { useEffect, useState } from 'react';
import { ChevronUp, Shield, Volume2, Wifi } from 'lucide-react';
import './TrayPinAnimation.css';

interface TrayPinAnimationProps {
  iconSrc?: string;
}

export function TrayPinAnimation({ iconSrc = 'icon.png' }: TrayPinAnimationProps) {
  // The keyframes start when the stage mounts. Wait until the app icon is
  // decoded so the first run never animates an empty slot while it loads.
  const [iconReady, setIconReady] = useState(false);

  useEffect(() => {
    let active = true;
    setIconReady(false);
    const image = new Image();
    const ready = () => {
      if (active) setIconReady(true);
    };
    image.onload = ready;
    image.onerror = ready;
    image.src = iconSrc;
    if (typeof image.decode === 'function') {
      image.decode().then(ready).catch(() => { /* onload/onerror still settle */ });
    }
    return () => {
      active = false;
      image.onload = null;
      image.onerror = null;
    };
  }, [iconSrc]);

  return (
    <div aria-hidden="true" className={`tray-pin-anim-stage${iconReady ? ' is-ready' : ''}`}>
      {/* Taskbar overflow flyout */}
      <div className="tray-pin-anim-flyout">
        <div className="tray-pin-anim-dummy">
          <Shield size={11} strokeWidth={2} />
        </div>
        <div className="tray-pin-anim-source-cell">
          <div className="tray-pin-anim-source-ghost" />
          <div className="tray-pin-anim-source-icon">
            <img src={iconSrc} alt="" draggable={false} className="tray-pin-anim-app-img" />
          </div>
        </div>
        <div className="tray-pin-anim-dummy">
          <span className="tray-pin-anim-dummy-dot" />
        </div>
        <div className="tray-pin-anim-dummy">
          <span className="tray-pin-anim-dummy-square" />
        </div>
        <div className="tray-pin-anim-dummy">
          <span className="tray-pin-anim-dummy-bar" />
        </div>
        <div className="tray-pin-anim-dummy">
          <span className="tray-pin-anim-dummy-diamond" />
        </div>
      </div>

      {/* Reduced-motion static arrow connecting flyout source cell to taskbar slot */}
      <svg viewBox="0 0 44 52" fill="none" className="tray-pin-anim-static-arrow">
        <path
          d="M14 4 C 4 22, 6 36, 15 44"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeDasharray="3 2.5"
          strokeLinecap="round"
        />
        <path
          d="M10.5 43.5 L 15.8 45 L 15.4 39.4"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {/* Bottom taskbar strip (left side stays empty: placeholders read as
          extra checkboxes next to the real one) */}
      <div className="tray-pin-anim-taskbar">

        <div className="tray-pin-anim-tray-cluster">
          <div className="tray-pin-anim-chevron">
            <span className="tray-pin-anim-chevron-ripple" />
            <ChevronUp size={12} strokeWidth={2.4} />
          </div>

          <div className="tray-pin-anim-slot">
            <div className="tray-pin-anim-slot-target" />
          </div>

          <div className="tray-pin-anim-system-icons">
            <Wifi size={11} strokeWidth={2.1} />
            <Volume2 size={11} strokeWidth={2.1} />
          </div>

          <span className="tray-pin-anim-clock">10:24</span>
        </div>
      </div>

      {/* Drop confirmation ring */}
      <div className="tray-pin-anim-drop-ring" />

      {/* App icon dragged from overflow flyout to taskbar slot */}
      <div className="tray-pin-anim-drag-icon">
        <img src={iconSrc} alt="" draggable={false} className="tray-pin-anim-app-img" />
      </div>

      {/* Crisp pointer cursor */}
      <svg viewBox="0 0 18 20" fill="none" className="tray-pin-anim-cursor">
        <path
          d="M3 2L3 16.2L6.6 12.7L9.2 18.1L11.6 17L9 11.7L14.2 11.3L3 2Z"
          fill="#FFFFFF"
          stroke="#111827"
          strokeWidth="1.7"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}
