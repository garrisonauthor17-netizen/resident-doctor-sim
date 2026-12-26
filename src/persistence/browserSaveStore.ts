export interface StorageLike {
  readonly length: number;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key(index: number): string | null;
}

/**
 * 仅负责按键存取已序列化字符串；存档结构校验由 save.ts 完成。
 */
export interface SaveStore {
  listSlots(): string[];
  load(slot: string): string | null;
  save(slot: string, serializedEnvelope: string): void;
  remove(slot: string): void;
}

export const DEFAULT_SAVE_NAMESPACE = 'night-shift-unfinished';

export function createBrowserSaveStore(
  storage: StorageLike,
  namespace: string = DEFAULT_SAVE_NAMESPACE,
): SaveStore {
  const prefix = `${namespace}:save:`;

  return {
    listSlots(): string[] {
      const slots: string[] = [];
      for (let index = 0; index < storage.length; index += 1) {
        const key = storage.key(index);
        if (key?.startsWith(prefix)) slots.push(key.slice(prefix.length));
      }
      return slots.sort();
    },
    load(slot: string): string | null {
      return storage.getItem(`${prefix}${slot}`);
    },
    save(slot: string, serializedEnvelope: string): void {
      storage.setItem(`${prefix}${slot}`, serializedEnvelope);
    },
    remove(slot: string): void {
      storage.removeItem(`${prefix}${slot}`);
    },
  };
}
