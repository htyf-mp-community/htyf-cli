import { _decorator, Component, Label, Node, sys, UITransform, Color } from 'cc';
import { onHostLifecycle, onHostMessage, sendToHost } from './htyf-sdk';

const { ccclass } = _decorator;

@ccclass('Demo')
export class Demo extends Component {
  private count = 0;
  private counter: Label | null = null;
  private status: Label | null = null;
  private unsubscribe: Array<() => void> = [];

  start() {
    this.count = Number(sys.localStorage.getItem('htyf-demo-count') || 0);
    this.addLabel('HTYF · COCOS', 220, 48, new Color(120, 214, 190));
    this.addLabel('Creator 3.8.8', 140, 28);
    this.counter = this.addLabel(`点击次数：${this.count}`, 0, 40);
    const button = this.addLabel('点我 +1', -110, 36, new Color(120, 214, 190));
    button.node.on(Node.EventType.TOUCH_END, this.increment, this);
    this.addLabel('计数自动保存 · 再次打开仍然保留', -200, 24);
    this.status = this.addLabel('编辑器预览', -300, 24);

    if (globalThis.mpCocos) {
      this.unsubscribe.push(onHostMessage(message => {
        if (message.type === 'hello') sendToHost({ type: 'ack', data: message.data });
      }));
      this.unsubscribe.push(onHostLifecycle(state => {
        if (this.status) this.status.string = `宿主状态：${state}`;
      }));
      sendToHost({ type: 'demo-ready', data: { count: this.count } });
    }
  }

  private increment() {
    this.count += 1;
    sys.localStorage.setItem('htyf-demo-count', String(this.count));
    if (this.counter) this.counter.string = `点击次数：${this.count}`;
    if (globalThis.mpCocos) sendToHost({ type: 'demo-count', data: { count: this.count } });
  }

  private addLabel(text: string, y: number, size: number, color = Color.WHITE): Label {
    const node = new Node('Label');
    node.layer = this.node.layer;
    this.node.addChild(node);
    node.setPosition(0, y);
    node.addComponent(UITransform).setContentSize(660, 72);
    const label = node.addComponent(Label);
    label.string = text;
    label.fontSize = size;
    label.lineHeight = size + 8;
    label.color = color;
    label.horizontalAlign = Label.HorizontalAlign.CENTER;
    label.verticalAlign = Label.VerticalAlign.CENTER;
    return label;
  }

  onDestroy() {
    for (const off of this.unsubscribe) off();
    this.unsubscribe = [];
  }
}
