import { Component } from "react";
import { tr } from "../i18n";

// If a page crashes, only that page is replaced (the menu stays), instead of the whole app going blank.
// Moving to another page clears it.
export default class ErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err) {
    console.error("Page crashed:", err);
  }
  componentDidUpdate(prev) {
    if (this.state.failed && prev.page !== this.props.page) this.setState({ failed: false });
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="max-w-lg mx-auto px-4 pt-[calc(64px+env(safe-area-inset-top))] text-center space-y-3">
        <h1 className="text-lg font-bold">{tr("This page stopped working")}</h1>
        <p className="text-sm text-slate-600">{tr("Your reports and settings are safe. Try again, or open another page.")}</p>
        <button type="button" onClick={() => window.location.reload()} className="h-12 px-6 rounded-2xl bg-blue-600 text-white text-[15px] font-semibold">
          {tr("Try again")}
        </button>
      </div>
    );
  }
}
