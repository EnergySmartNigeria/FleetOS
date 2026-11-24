// Redux type definitions to handle import issues
export interface PayloadAction<T = any> {
  type: string;
  payload: T;
}

// TypedUseSelectorHook type definition
export type TypedUseSelectorHook<TState> = <TSelected>(
  selector: (state: TState) => TSelected,
  equalityFn?: (left: TSelected, right: TSelected) => boolean
) => TSelected;
