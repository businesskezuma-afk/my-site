'use client'

import {useField} from './Control'

export function useStoreView(name, initial) {
  const {data}=useField('view:'+name)
  return data===undefined?initial:data
}
