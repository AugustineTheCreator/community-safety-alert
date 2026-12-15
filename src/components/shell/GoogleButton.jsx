// Plain "Continue with Google" button (no Google logo file needed).
export default function GoogleButton({ onClick, disabled, children = "Continue with Google" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="w-full h-[54px] rounded-2xl border border-slate-300 bg-white text-ink text-base font-semibold flex items-center justify-center gap-2.5 hover:bg-slate-50 disabled:opacity-60"
    >
      <span
        aria-hidden="true"
        className="h-6 w-6 rounded-full border-2 border-blue-600 text-blue-600 text-[13px] font-extrabold flex items-center justify-center"
      >
        G
      </span>
      {children}
    </button>
  );
}
