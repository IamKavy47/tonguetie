import PeekCard from "./PeekCard";

export default function AuthCard({ title, error, note, busy, onSubmit, children, footer }) {
  const mood = busy ? "thinking" : error ? "flag" : note ? "celebrating" : "idle";
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5 py-8">
      <PeekCard mood={mood}>
        <p className="mt-1 text-center text-2xl font-black tracking-tight">Tongue<span className="text-coral">Tie</span></p>
        <h1 className="mb-5 mt-1 text-center text-mute">{title}</h1>
        <form onSubmit={onSubmit} className="flex flex-col gap-3">{children}</form>
        {error && <p role="alert" className="mt-3 text-center text-sm font-bold text-coral">{error}</p>}
        {note && <p role="status" className="mt-3 text-center text-sm font-bold text-leaf">{note}</p>}
      </PeekCard>
      <div className="mt-6 flex flex-col items-center gap-3">{footer}</div>
    </main>
  );
}
