/** Placeholder body for pages not built yet. Lists what the page will hold. */
export default function ComingSoon({ items = [] }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6">
      <p className="text-sm font-medium text-slate-700">This page is next on the build list.</p>
      {items.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-600">
          {items.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
