import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';
Object.defineProperty(Element.prototype, 'scrollIntoView', { value: vi.fn(), writable: true });
Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
  value: function () {
    this.setAttribute('open', '');
  },
  writable: true,
});
Object.defineProperty(HTMLDialogElement.prototype, 'close', {
  value: function () {
    this.removeAttribute('open');
  },
  writable: true,
});
