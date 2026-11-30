import type {StateStorage} from 'zustand/middleware';

let unavailable = false;
export const storageUnavailable = () => unavailable;
export const browserStorage:StateStorage = {
  getItem: key=>{try{return window.localStorage.getItem(key)}catch{unavailable=true;return null}},
  setItem: (key,value)=>{try{window.localStorage.setItem(key,value)}catch{unavailable=true}},
  removeItem: key=>{try{window.localStorage.removeItem(key)}catch{unavailable=true}},
};
