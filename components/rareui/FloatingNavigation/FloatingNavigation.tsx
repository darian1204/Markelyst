'use client';

import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion, type Variants } from 'framer-motion';
import { cn } from '@/lib/utils';

// --- Types ---
interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
}

interface FloatingNavigationProps {
  items?: NavItem[];
  className?: string;
  activeId?: string;
  onItemSelect?: (id: string) => void;
  autoHide?: boolean;
  'aria-label'?: string;
}

// --- Icons (Internal SVGs for reliability) ---
const HomeIcon = ({ className }: { className?: string }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    <polyline points="9 22 9 12 15 12 15 22" />
  </svg>
);
const SearchIcon = ({ className }: { className?: string }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <circle cx="11" cy="11" r="8" />
    <path d="m21 21-4.3-4.3" />
  </svg>
);
const BellIcon = ({ className }: { className?: string }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
  </svg>
);
const UserIcon = ({ className }: { className?: string }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </svg>
);
const SettingsIcon = ({ className }: { className?: string }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.1a2 2 0 0 1-1-1.72v-.51a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const defaultItems: NavItem[] = [
  { id: 'home', label: 'Home', icon: <HomeIcon className="h-5 w-5" /> },
  { id: 'search', label: 'Search', icon: <SearchIcon className="h-5 w-5" /> },
  { id: 'notifications', label: 'Inbox', icon: <BellIcon className="h-5 w-5" /> },
  { id: 'profile', label: 'Profile', icon: <UserIcon className="h-5 w-5" /> },
  { id: 'settings', label: 'Settings', icon: <SettingsIcon className="h-5 w-5" /> },
];

const iconVariants: Record<string, Variants> = {
  home: {
    active: { scale: 1.1, y: -2, transition: { type: 'spring', stiffness: 400, damping: 10 } },
    inactive: { scale: 1, y: 0 },
  },
  search: {
    active: {
      rotate: [0, -10, 10, 0],
      scale: 1.1,
      transition: { duration: 0.5, ease: 'easeInOut' },
    },
    inactive: { rotate: 0, scale: 1 },
  },
  notifications: {
    active: { rotate: [0, 15, -15, 10, -10, 0], transition: { duration: 0.5 } },
    inactive: { rotate: 0 },
  },
  profile: {
    active: { scale: 1.1, transition: { type: 'spring', stiffness: 300 } },
    inactive: { scale: 1 },
  },
  settings: {
    active: { rotate: 90, transition: { type: 'spring', stiffness: 200 } },
    inactive: { rotate: 0 },
  },
};

export default function FloatingNavigation({
  items = defaultItems,
  className,
  activeId,
  onItemSelect,
  autoHide = true,
  'aria-label': ariaLabel,
}: FloatingNavigationProps) {
  const [activeTab, setActiveTab] = useState(activeId ?? items[0]?.id ?? '');
  const [hoveredTab, setHoveredTab] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const lastScrollY = useRef(0);
  const scrollFrame = useRef<number | null>(null);
  const reduced = useReducedMotion() ?? false;

  useEffect(() => {
    buttonRefs.current = buttonRefs.current.slice(0, items.length);
  }, [items]);

  useEffect(() => {
    if (activeId && items.some((item) => item.id === activeId)) setActiveTab(activeId);
  }, [activeId, items]);

  useEffect(() => {
    if (!autoHide) {
      setHidden(false);
      return;
    }

    lastScrollY.current = window.scrollY;
    const updateVisibility = () => {
      const currentScrollY = Math.max(window.scrollY, 0);
      const scrollDelta = currentScrollY - lastScrollY.current;
      const maxScrollY = document.documentElement.scrollHeight - window.innerHeight;
      const atTop = currentScrollY <= 12;
      const atBottom = maxScrollY <= 0 || maxScrollY - currentScrollY <= 12;

      if (atTop || atBottom || scrollDelta < -2) setHidden(false);
      else if (scrollDelta > 4) setHidden(true);

      lastScrollY.current = currentScrollY;
      scrollFrame.current = null;
    };
    const onScroll = () => {
      if (scrollFrame.current !== null) return;
      scrollFrame.current = window.requestAnimationFrame(updateVisibility);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (scrollFrame.current !== null) window.cancelAnimationFrame(scrollFrame.current);
      scrollFrame.current = null;
    };
  }, [autoHide]);

  const selectTab = (id: string) => {
    setActiveTab(id);
    onItemSelect?.(id);
  };

  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const nextIndex = (index + 1) % items.length;
      const nextId = items[nextIndex].id;
      selectTab(nextId);
      buttonRefs.current[nextIndex]?.focus();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prevIndex = (index - 1 + items.length) % items.length;
      const prevId = items[prevIndex].id;
      selectTab(prevId);
      buttonRefs.current[prevIndex]?.focus();
    }
  };

  return (
    <motion.div
      initial={false}
      animate={{
        transform: `translate3d(-50%, ${hidden ? '140%' : '0%'}, 0)`,
        opacity: hidden ? 0 : 1,
      }}
      transition={reduced ? { duration: 0.01 } : { duration: 0.24, ease: [0.23, 1, 0.32, 1] }}
      aria-hidden={hidden || undefined}
      className={cn('fixed bottom-8 left-1/2 z-50 will-change-transform', hidden && 'pointer-events-none', className)}
    >
      <div
        className="flex items-center gap-1.5 rounded-full border border-app-border/80 bg-app-surface/90 p-2 shadow-xl backdrop-blur-xl transition-[background-color,border-color,box-shadow] duration-200 hover:shadow-2xl"
        role="tablist"
        aria-label={ariaLabel}
      >
        {items.map((item, index) => {
          const isActive = activeTab === item.id;
          const isHovered = hoveredTab === item.id;
          const iconVariant = iconVariants[item.id] ?? iconVariants.home;

          return (
            <button
              key={item.id}
              ref={(el) => {
                buttonRefs.current[index] = el;
              }}
              type="button"
              onClick={() => selectTab(item.id)}
              onKeyDown={(e) => handleKeyDown(e, index)}
              onMouseEnter={() => setHoveredTab(item.id)}
              onMouseLeave={() => setHoveredTab(null)}
              aria-label={item.label}
              className={cn(
                'relative flex h-12 w-12 appearance-none items-center justify-center rounded-full border-none bg-transparent p-0 text-[0px] leading-none transition-colors duration-200 outline-none select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-app-accent',
                isActive
                  ? 'bg-app-primary-strong text-app-on-strong shadow-md'
                  : 'text-app-primary hover:bg-app-surface-muted hover:text-app-text'
              )}
              style={{ WebkitTapHighlightColor: 'transparent' }}
              role="tab"
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
            >
              {/* Hover Background - Subtle light pill */}
              {isHovered && !isActive && (
                <motion.div
                  layoutId="nav-hover"
                  className="absolute inset-0 rounded-full bg-app-surface-muted"
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                />
              )}

              {/* Active Background - Glowing Pill with Gradient */}
              {isActive && (
                <motion.div
                  layoutId="nav-active"
                  className="absolute inset-0 rounded-full bg-app-primary-strong shadow-md"
                  transition={{ type: 'spring', stiffness: 350, damping: 30 }}
                />
              )}

              {/* Icon layer with unique animations */}
              <motion.span
                className={cn(
                  'relative z-10 block',
                  isActive ? 'text-app-on-strong' : 'text-app-primary'
                )}
                variants={iconVariant}
                animate={isActive ? 'active' : 'inactive'}
              >
                {item.icon}
              </motion.span>

              {/* Tooltip */}
              <AnimatePresence>
                {isHovered && (
                  <motion.div
                    initial={{ opacity: 0, x: '-50%', y: 10, scale: 0.8 }}
                    animate={{ opacity: 1, x: '-50%', y: -50, scale: 1 }}
                    exit={{ opacity: 0, x: '-50%', y: 10, scale: 0.8 }}
                    transition={{ duration: 0.2, ease: 'easeOut' }}
                    className="pointer-events-none absolute top-0 left-1/2 rounded-lg border border-app-primary/30 bg-app-primary-strong px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-app-on-strong shadow-xl"
                  >
                    <div className="absolute inset-x-0 -bottom-1 mx-auto h-2 w-2 rotate-45 bg-app-primary-strong" />
                    {item.label}
                  </motion.div>
                )}
              </AnimatePresence>
            </button>
          );
        })}
      </div>
    </motion.div>
  );
}
