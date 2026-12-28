import { create } from 'zustand';
import { persist } from 'zustand/middleware';

type OptionValues = {
  hideTableSeconds: boolean;
};

const defaultOptions: OptionValues = {
  hideTableSeconds: false,
};

export type RundownOptionKeys = keyof OptionValues;

export interface RundownOptions extends OptionValues {
  setOption: <K extends RundownOptionKeys>(key: K, value: OptionValues[K]) => void;
}

export const usePersistedRundownOptions = create<RundownOptions>()(
  persist(
    (set) => {
      return {
        ...defaultOptions,
        setOption: (key, value) => set((state) => ({ ...state, [key]: value })),
      };
    },
    {
      name: 'editor-options',
    },
  ),
);

export enum RundownViewMode {
  List = 'list',
  Table = 'table',
}
