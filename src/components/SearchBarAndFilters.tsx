import React from 'react';
import { Category } from '../types/portal';

interface SearchBarAndFiltersProps {
  selectedCategory: string; // 'all' or category id
  onSelectCategory: (categoryId: string) => void;
  categories: Category[];
  categoryCounts: Record<string, number>;
  totalCount: number;
}

export const SearchBarAndFilters: React.FC<SearchBarAndFiltersProps> = ({
  selectedCategory,
  onSelectCategory,
  categories,
  categoryCounts,
  totalCount,
}) => {
  return (
    <div className="flex items-center justify-start sm:justify-center overflow-x-auto pb-1 no-scrollbar gap-2 px-1">
      {/* All Tab */}
      <button
        type="button"
        onClick={() => onSelectCategory('all')}
        className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap transition-all duration-200 flex items-center gap-2 shrink-0 ${
          selectedCategory === 'all'
            ? 'bg-[#F54F1B] text-white shadow-md shadow-[#F54F1B]/25 font-semibold'
            : 'bg-white/85 hover:bg-white text-[#1E223D] border border-[#1E223D]/12 shadow-xs'
        }`}
      >
        <span>ทั้งหมด</span>
        <span
          className={`text-xs font-mono tabular-nums font-semibold ${
            selectedCategory === 'all' ? 'text-white/90' : 'text-[#4B5277]'
          }`}
        >
          ({totalCount})
        </span>
      </button>

      {/* Dynamic Categories */}
      {categories.map((cat) => {
        const isSelected = selectedCategory === cat.id;
        const count = categoryCounts[cat.id] || 0;
        return (
          <button
            type="button"
            key={cat.id}
            onClick={() => onSelectCategory(cat.id)}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap transition-all duration-200 flex items-center gap-2 shrink-0 ${
              isSelected
                ? 'bg-[#F54F1B] text-white shadow-md shadow-[#F54F1B]/25 font-semibold'
                : 'bg-white/85 hover:bg-white text-[#1E223D] border border-[#1E223D]/12 shadow-xs'
            }`}
          >
            <span>{cat.name}</span>
            <span
              className={`text-xs font-mono tabular-nums font-semibold ${
                isSelected ? 'text-white/90' : 'text-[#4B5277]'
              }`}
            >
              ({count})
            </span>
          </button>
        );
      })}
    </div>
  );
};

