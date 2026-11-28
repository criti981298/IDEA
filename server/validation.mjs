import {db,list} from './store.mjs';
import {validateRecord as validate} from '../shared/validation.js';
export {fail,mediaUrl,validateSettings} from '../shared/validation.js';
export function validateRecord(collection,value,id){
 const media=collection==='videos'?db.prepare("SELECT * FROM media WHERE url=? AND kind='video'").get(value.src):null;
 return validate(collection,value,id,media,collection==='videos'?list('videos'):[]);
}
