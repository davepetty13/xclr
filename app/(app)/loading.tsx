// While a tab loads: quiet grey shapes where the title, big number and rows go.
export default function AppLoading() {
  return (
    <main data-app-loading aria-busy="true" className="flex flex-col gap-5 px-[22px] pb-6 pt-5">
      <span className="sr-only" role="status">
        Loading…
      </span>
      <div aria-hidden="true" className="flex animate-pulse flex-col gap-5">
        <div className="h-7 w-32 rounded-control bg-segment" />
        <div className="flex items-center justify-between">
          <div className="h-20 w-44 rounded-tile bg-segment" />
          <div className="h-[104px] w-[104px] rounded-full bg-segment" />
        </div>
        <div className="h-14 rounded-control bg-segment" />
        <div className="h-14 rounded-control bg-segment" />
        <div className="h-14 rounded-control bg-segment" />
      </div>
    </main>
  );
}
