export interface Session {
  id: string;
  name: string;
  createdAt: string;
}

export interface Spin {
  id: number;
  sessionId: string;
  number: number;
  sequence: number;
  createdAt: string;
}

export interface SessionSummary extends Session {
  spinCount: number;
  latestNumber: number | null;
}

export interface SessionDetails extends Session {
  spinCount: number;
  spins: Spin[];
}

export interface SessionStats {
  sessionId: string;
  spinCount: number;
  zeroCount: number;
  zeroPercentage: number;
  latestNumber: number | null;
  firstSpinAt: string | null;
  latestSpinAt: string | null;
}
