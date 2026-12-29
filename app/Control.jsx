'use client'

import {useCallback,useLayoutEffect,useRef,useSyncExternalStore} from 'react'
import {read,patch,register,subscribeField} from './services/fields'

export function useField(id) {
  const subscribe=useCallback(notify=>subscribeField(id,notify),[id])
  return useSyncExternalStore(subscribe,()=>read(id),()=>read(null))
}

// Keep the original HTML semantics. React owns the value, presentation and handlers.
export function Control({as:Tag, id, stateKey=id, children, ...props}) {
  const field=useField(stateKey)
  const ref=useRef(null)
  const input=['input','textarea','select'].includes(Tag)
  const check=props.type==='checkbox'
  const file=props.type==='file'
  const {text,display,style,focusRequest,scrollRequest,revision,files,resetValues,custom,...bindings}=field
  useLayoutEffect(()=>{
    const node=ref.current
    const initial=!input?{}:file?{files:[]}:check?{checked:node.checked}:{value:node.value}
    return register(stateKey,node.form?.id,initial)
  },[stateKey,input,file,check])
  useLayoutEffect(()=>{
    if(focusRequest)ref.current?.focus()
  },[focusRequest])
  useLayoutEffect(()=>{
    if(scrollRequest&&id==='checkoutBox')ref.current?.scrollTo({top:0})
    else if(scrollRequest)ref.current?.scrollIntoView(scrollRequest)
  },[scrollRequest,id])
  const attrs={...props,...bindings,id,ref}
  if(style||display!==undefined)attrs.style={...props.style,...style,...(display!==undefined?{display}:{})}
  if(input){
    const update=event=>{
      const node=event.currentTarget
      patch(stateKey,file?{files:Array.from(node.files)}:check?{checked:node.checked}:{value:node.value,custom:true})
    }
    if(file)return <input key={revision||0} {...attrs} onChange={update}/>
    if(check){
      attrs.checked=field.checked??props.defaultChecked??false
      delete attrs.defaultChecked
    }else{
      const first=Array.isArray(children)?children[0]:children
      attrs.value=field.value??props.defaultValue??first?.props?.value??first?.props?.children??''
      delete attrs.defaultValue
    }
    attrs.onChange=e=>{update(e);props.onChange?.(e)}
    if(props.onInput)attrs.onInput=e=>{update(e);props.onInput(e)}
  }
  return <Tag {...attrs}>{text!==undefined?text:children}</Tag>
}
