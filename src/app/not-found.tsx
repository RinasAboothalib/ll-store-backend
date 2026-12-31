export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6 text-slate-900">
      <div className="text-center space-y-3">
        <h1 className="text-xl font-semibold">Page Not Found</h1>
        <p className="text-sm text-slate-500">The requested page could not be found.</p>
        <a href="/admin" className="text-xs font-medium text-orange-700 underline">Go to Admin Dashboard</a>
      </div>
    </div>
  );
}
