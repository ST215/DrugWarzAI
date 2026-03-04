import { GlobalWindow } from 'happy-dom';

const window = new GlobalWindow({ url: 'http://localhost' });

Object.assign(globalThis, {
  window,
  document: window.document,
  navigator: window.navigator,
  HTMLElement: window.HTMLElement,
  HTMLButtonElement: window.HTMLButtonElement,
  HTMLDivElement: window.HTMLDivElement,
  HTMLInputElement: window.HTMLInputElement,
  Node: window.Node,
  Event: window.Event,
  MouseEvent: window.MouseEvent,
  DocumentFragment: window.DocumentFragment,
  MutationObserver: window.MutationObserver,
  customElements: window.customElements,
});
