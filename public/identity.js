// The first eleven choices retain their original meaning in saved looks.
// After accessories come face, build and eye colour. Each fits one wire digit.
export const eyeColors=['#5196c1','#77503a','#729066','#32313c','#c88b46','#97a8b5']
export const faceNames=[
 ['Theo','Finn','Kenji','Mateo','Andre','Noah','Kai','Oscar','Classic'],
 ['Thea','Luna','Mei','Elena','Amara','Ivy','Mia','Chloe','Classic']
]
export const builds=['Slim','Normal','Fat']
export const defaults=[
 [0,0,3,6,0,0,0,0,3,3,3,0,1,0],
 [1,0,1,1,1,2,2,0,3,3,3,0,1,1]
]
export const bounds=[1,5,5,6,5,5,5,5,4,3,4,8,2,5]
export function restored(stored){
 const id=stored?.[0]===1?1:0
 if(!Array.isArray(stored)||stored.length<11)return defaults[id].slice()
 const previous=['01000000000','11111220210']
 if(stored.length===11&&stored.join('')===previous[id])return defaults[id].slice()
 const result=defaults[id].map((v,i)=>Number.isInteger(stored[i])&&stored[i]>=0&&stored[i]<=bounds[i]?stored[i]:v)
 return result
}
// With equal equipment, changing body build has no effect on speed or reach.
// Values scale the shoulders, natural waist, hips, depth, upper arm and legs.
export const bodyShapes=[
 {shoulder:.915,waist:.815,hip:.885,chest:.885,belly:.78,arm:.82,thigh:.825,calf:.875,neck:.90},
 {shoulder:1,waist:1,hip:1,chest:1,belly:1,arm:1,thigh:1,calf:1,neck:1},
 {shoulder:1.135,waist:1.54,hip:1.32,chest:1.25,belly:1.66,arm:1.32,thigh:1.37,calf:1.17,neck:1.23}
]
export function shapeOf(outfit){return bodyShapes[outfit[12]]||bodyShapes[1]}
export const stature=outfit=>outfit?.[0] ? .941 : 1
// Eye spacing, opening, slant, arch, jaw, cheek, chin length, nose, mouth,
// resting smile, brow thickness. The values drive physical
// landmarks on a common animated head (the first fit is the reference).
export const features=[
 [35,1,.8,1,1,1,1,1,1,-.65,1],
 [33,1.13,-.2,1.28,1.14,1.045,.90,.82,1.12,2.9,.82],
 [35,.71,3.5,.63,.96,1.035,.96,.85,1.10,1.1,.89],
 [32,.89,1.5,1.15,1.23,1,1.09,1.18,1.28,.6,1.25],
 [37,1.04,2,.73,1.08,1.06,1,1.23,1.35,2.4,1.14],
 [31,.89,-1.4,.76,.93,.955,1.08,1.08,.94,-.7,.9],
 [36,.84,3.2,1.37,.89,.98,.94,.94,1.24,2.5,.82],
 [33,.78,.1,.55,1.24,1.04,1.06,1.31,1.19,-1.12,1.32]
]
