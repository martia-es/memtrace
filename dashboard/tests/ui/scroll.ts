/** jsdom has no IntersectionObserver: this stub lets a test say "the end of the list is on screen". */
const observers = new Set<IntersectionObserverStub>();

class IntersectionObserverStub {
  constructor(private callback: IntersectionObserverCallback) {}
  observe() {
    observers.add(this);
  }
  unobserve() {}
  disconnect() {
    observers.delete(this);
  }
  intersect() {
    this.callback([{ isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
  }
}
(globalThis as unknown as { IntersectionObserver: unknown }).IntersectionObserver = IntersectionObserverStub;

export const scrollToEnd = () => observers.forEach((o) => o.intersect());
