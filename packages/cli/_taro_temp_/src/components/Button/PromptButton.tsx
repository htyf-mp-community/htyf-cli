import { Button } from '@tarojs/components'
import Taro from '@tarojs/taro'
import './index.less'

export function PromptButton({ title }: { title: string }) {
  return (
    <Button className='button' onClick={() => Taro.showModal({ title, content: '这是一个提示' })}>
      {title} · 打开提示
    </Button>
  )
}
