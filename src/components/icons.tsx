import type { AgentId } from "@/lib/orchestrator/types";

type IconProps = { className?: string };

function Svg({ className = "size-5", children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {children}
    </svg>
  );
}

export const WorkspaceIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 5h16v10H4z" />
    <path d="M9 19h6M12 15v4" />
  </Svg>
);
export const MarketplaceIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
    <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
    <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
    <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
  </Svg>
);
export const ExecutionIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="5.5" cy="6" r="2" />
    <circle cx="18.5" cy="12" r="2" />
    <circle cx="5.5" cy="18" r="2" />
    <path d="M7.5 6H12a4 4 0 0 1 4 4v0M7.5 18H12a4 4 0 0 0 4-4v0" />
  </Svg>
);
export const LogsIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M8 6h12M8 12h12M8 18h12" />
    <path d="M4 6h.01M4 12h.01M4 18h.01" />
  </Svg>
);
export const HistoryIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 12a8 8 0 1 0 2.6-5.9" />
    <path d="M4 4.5V8h3.5M12 8v4.2l2.8 1.8" />
  </Svg>
);
export const SettingsIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
    <circle cx="15" cy="7" r="2" />
    <circle cx="9" cy="17" r="2" />
  </Svg>
);
export const ArrowIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Svg>
);
export const StopIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="7" y="7" width="10" height="10" rx="2" />
  </Svg>
);
export const CheckIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Svg>
);
export const CrossIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M7 7l10 10M17 7L7 17" />
  </Svg>
);
export const CopyIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15V6a2 2 0 0 1 2-2h9" />
  </Svg>
);
export const SpeakerIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" />
    <path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11" />
  </Svg>
);
export const SpeakerOffIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" />
    <path d="M16 9.500l5 5M21 9.500l-5 5" />
  </Svg>
);
export const MicIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="9" y="3.500" width="6" height="11" rx="3" />
    <path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3" />
  </Svg>
);
export const ClipIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M20 11.5l-7.8 7.8a5 5 0 0 1-7.100-7.100l8.200-8.200a3.300 3.300 0 0 1 4.700 4.700l-8.200 8.200a1.700 1.700 0 0 1-2.400-2.400l7.500-7.500" />
  </Svg>
);
export const OrchestratorIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 4v5M12 9l-6 5M12 9l6 5" />
    <circle cx="12" cy="4" r="1.6" />
    <circle cx="6" cy="16" r="2" />
    <circle cx="18" cy="16" r="2" />
    <circle cx="12" cy="19" r="1.6" />
    <path d="M12 9v8.4" />
  </Svg>
);

const AGENT_PATHS: Record<AgentId, React.ReactNode> = {
  research: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="M20 20l-4.6-4.6" />
    </>
  ),
  analyst: <path d="M5 20V10M12 20V4M19 20v-7" />,
  marketing: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 12h.01" />
    </>
  ),
  writer: (
    <>
      <path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3z" />
      <path d="M13.5 7.5l3 3" />
    </>
  ),
  report: (
    <>
      <path d="M7 3h7l5 5v13H7z" />
      <path d="M14 3v5h5M10 13h6M10 17h6" />
    </>
  ),
};

export function AgentIcon({ agentId, className }: IconProps & { agentId: AgentId }) {
  return <Svg className={className}>{AGENT_PATHS[agentId]}</Svg>;
}
