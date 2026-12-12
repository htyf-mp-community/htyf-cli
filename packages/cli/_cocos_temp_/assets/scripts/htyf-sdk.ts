export type CocosMessage = {type: string; data?: unknown};
type Listener = (message: CocosMessage) => void;
declare global {
  var mpCocos: {send(message: string): void} | undefined;
  var __mpCocosReceive: ((message: string) => void) | undefined;
}
const listeners = new Set<Listener>();
export function sendToHost(message: CocosMessage): void {
  if (!message || typeof message.type !== 'string') throw new TypeError('Cocos messages require a string type.');
  if (!globalThis.mpCocos) throw new Error('This game is not running inside an mp-cocos native View.');
  globalThis.mpCocos.send(JSON.stringify(message));
}
export function onHostMessage(listener: Listener): () => void {
  listeners.add(listener);
  globalThis.__mpCocosReceive = serialized => {
    const message = JSON.parse(serialized) as CocosMessage;
    if (!message || typeof message.type !== 'string') throw new TypeError('Invalid host message');
    for (const callback of [...listeners]) callback(message);
  };
  return () => {listeners.delete(listener);};
}

let requestSequence = 0;
/** Invoke a published HTYF SDK method in this mini-program's scoped host client. */
export function callHost(method: string, args: unknown[] = [], timeoutMs = 15000): Promise<unknown> {
  const id = `cocos-${++requestSequence}`;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {unsubscribe(); reject(new Error(`Host SDK request timed out: ${method}`));}, timeoutMs);
    const unsubscribe = onHostMessage(message => {
      if (message.type !== 'sdk-response') return;
      const response = message.data as {id?: string; error?: string; result?: unknown};
      if (response?.id !== id) return;
      clearTimeout(timer); unsubscribe();
      if (response.error) reject(new Error(response.error)); else resolve(response.result);
    });
    try {sendToHost({type: 'sdk-request', data: {id, method, args}});}
    catch (error) {clearTimeout(timer); unsubscribe(); reject(error);}
  });
}

export type HostLifecycleState = 'resume' | 'pause' | 'inactive';
/** Subscribe before requesting the current state so async Creator boot cannot lose it. */
export function onHostLifecycle(listener: (state: HostLifecycleState) => void): () => void {
  const unsubscribe = onHostMessage(message => {
    if (message.type !== 'host-lifecycle') return;
    const state = (message.data as {state?: unknown})?.state;
    if (state === 'resume' || state === 'pause' || state === 'inactive') listener(state);
  });
  try {sendToHost({type: 'host-lifecycle-request'});} catch (error) {unsubscribe(); throw error;}
  return unsubscribe;
}
export function onAIEvent(listener: (event: unknown) => void): () => void {
  return onHostMessage(message => {if (message.type === 'ai-event') listener(message.data);});
}

export interface HostLayoutRect {left: number; top: number; width: number; height: number}
export interface HostLayout {
  revision: number;
  layoutEpoch: number;
  coordinateSpace: 'cocos-surface-normalized';
  capsule: HostLayoutRect & {right: number; bottom: number};
  /** Logical window coordinates of this embedded game View. */
  surface: HostLayoutRect;
}
/** Capsule coordinates are relative to the game View, independent of pixel density. */
export function onHostLayout(listener: (layout: HostLayout) => void): () => void {
  const unsubscribe = onHostMessage(message => {
    if (message.type !== 'host-layout') return;
    const layout = message.data as HostLayout | undefined;
    if (layout?.coordinateSpace === 'cocos-surface-normalized') listener(layout);
  });
  try {sendToHost({type: 'host-layout-request'});} catch (error) {unsubscribe(); throw error;}
  return unsubscribe;
}
