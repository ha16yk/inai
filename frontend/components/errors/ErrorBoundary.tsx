"use client";

import { Component, type ReactNode, type ErrorInfo } from "react";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message ?? "Unknown error" };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Report to admin error log (fire-and-forget)
    fetch("/api/errors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "frontend",
        message: error?.message ?? "Unknown error",
        stack: (error?.stack ?? "") + "\n\nComponent stack:\n" + (info?.componentStack ?? ""),
        url: typeof window !== "undefined" ? window.location.href : null,
      }),
    }).catch(() => {/* swallow */});
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;
      return (
        <div className="flex flex-col items-center justify-center min-h-[40vh] gap-4 p-8">
          <div className="border border-red-500/30 bg-red-500/5 p-6 max-w-md w-full flex flex-col gap-3">
            <span className="font-mono text-[10px] text-red-400 uppercase tracking-widest">Something went wrong</span>
            <p className="font-body text-sm text-text-secondary">{this.state.message}</p>
            <button
              onClick={() => this.setState({ hasError: false, message: "" })}
              className="self-start font-mono text-[10px] uppercase tracking-widest px-4 py-2 border border-bg-border text-text-muted hover:text-text-primary hover:border-text-muted transition-colors mt-2"
            >
              Try again
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
