import { useRef, useEffect } from "react";
import { Search, X } from "lucide-react";

const GlobalSearch = ({ query, setQuery, theme, focusKey }) => {
  const inputRef = useRef(null);

  useEffect(() => {
    if (focusKey) inputRef.current?.focus();
  }, [focusKey]);

  const clearSearch = () => {
    setQuery("");
    inputRef.current?.focus();
  };

  return (
    <div className="relative w-full max-w-md">
      <input
        ref={inputRef}
        id="food-search"
        type="search"
        aria-label="Search food"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search food items..."
        className={`w-full scroll-mt-20 py-2.5 pl-10 pr-10 rounded-full text-base sm:text-sm border transition-all duration-200 focus:outline-none focus:ring-2 [&::-webkit-search-cancel-button]:hidden ${
          theme === "dark"
            ? "bg-white/[0.06] hover:bg-white/[0.08] focus:bg-white/[0.1] border-white/10 text-white placeholder-neutral-400 focus:border-orange-500/60 focus:ring-orange-500/20"
            : "bg-gray-100/80 hover:bg-gray-100 focus:bg-white border-gray-200 text-gray-900 placeholder-gray-400 focus:border-orange-500 focus:ring-orange-500/20"
        }`}
      />

      <Search aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />

      {query && (
        <button
          type="button"
          onClick={clearSearch}
          aria-label="Clear food search"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full text-gray-500 transition hover:bg-black/10 hover:text-gray-700 dark:text-neutral-400 dark:hover:bg-white/10 dark:hover:text-white"
        >
          <X aria-hidden="true" className="w-4 h-4" />
        </button>
      )}
    </div>
  );
};

export default GlobalSearch;
