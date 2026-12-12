import React from 'react'
import globe from './globe.webp'
export default function Earth(){
  return <div className="sky" aria-hidden="true"><div className="orbit"><img alt="" fetchPriority="high" src={globe}/></div></div>
}
