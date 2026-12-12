export function detect(){
  const ua=navigator.userAgent
  if(/Android TV|SmartTV|GoogleTV|AFT[A-Z]|Android.*TV;/i.test(ua))return 4
  if(/Android/i.test(ua))return 1
  if(/iPhone|iPad|iPod/i.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1))return 0
  if(/Macintosh|Mac OS/i.test(ua))return 2
  if(/Windows/i.test(ua))return 3
  return 0
}
