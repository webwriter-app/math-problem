import InteractionManager from './interaction-manager';

export default class CanvasManager extends InteractionManager {
  public abstractRightAngle = false;

  /** Compare the exported drawing, never transient selection, tools or cursor state. */
  private lastDrawing = '';

  public load(figure: Figure) {
    this.import({ children: figure } as Partial<ReturnType<this['export']>>);
    this.lastDrawing = JSON.stringify(this.export().children ?? []);
  }

  public changes() {
    const children = this.export().children ?? [];
    const drawing = JSON.stringify(children);
    if (drawing === this.lastDrawing) return;
    this.lastDrawing = drawing;
    return children;
  }
}

export type Figure = NonNullable<ReturnType<CanvasManager['export']>['children']>;
