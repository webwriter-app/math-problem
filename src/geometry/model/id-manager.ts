export default class IDManager {
  static id = 1;
  static getID() {
    return this.id++;
  }
  /** Keeps an id given in the data from being handed out again. */
  static reserve(id: number) {
    if (Number.isFinite(id) && id >= this.id) this.id = Math.floor(id) + 1;
  }
}
