import { useState,useEffect,createContext,useContext } from 'react';
import { type User } from '@shared/schema';
import {vaultGet,vaultPut,vaultHas} from '@/lib/local-vault';
const SESSION_KEY='matreniksz_user';
export type AuthUser=Omit<User,'passwordHash'>;
const INDEX='matrenikz.local.accounts.v1';
function loadSession():AuthUser|null{try{const x=localStorage.getItem(SESSION_KEY);return x?JSON.parse(x):null}catch{return null}}
function saveSession(u:AuthUser){localStorage.setItem(SESSION_KEY,JSON.stringify(u))}
function accounts():string[]{try{return JSON.parse(localStorage.getItem(INDEX)||'[]')}catch{return []}}
function saveAccounts(a:string[]){localStorage.setItem(INDEX,JSON.stringify(a))}
interface AuthContextValue{currentUser:AuthUser|null;isLoading:boolean;sessionVerified:boolean;error:string|null;login:(u:string,p:string)=>Promise<boolean>;register:(u:string,d:string,p:string,r?:string)=>Promise<boolean>;loginAsGuest:(l:string)=>Promise<boolean>;logout:()=>void;clearError:()=>void;setCurrentUser:(u:AuthUser)=>void}
export const AuthContext=createContext<AuthContextValue|null>(null);
export function createAuthState(){const [currentUser,setUser]=useState<AuthUser|null>(loadSession);const [isLoading,setLoading]=useState(false);const [error,setError]=useState<string|null>(null);const [sessionVerified,setVerified]=useState(false);
 useEffect(()=>{setVerified(true)},[]);
 const activate=(u:AuthUser)=>{saveSession(u);setUser(u)};
 async function register(username:string,displayName:string,password:string):Promise<boolean>{setLoading(true);setError(null);try{const name=username.trim().toLowerCase();if(!/^[a-z0-9_]{3,32}$/.test(name))throw Error('Имя пользователя: 3–32 символа, латиница, цифры и _');if(password.length<8)throw Error('Пароль должен содержать не менее 8 символов');if(accounts().includes(name))throw Error('Этот локальный профиль уже существует на устройстве');const id=crypto.randomUUID();const user:any={id,username:name,displayName:displayName.trim()||name,isGuest:false,createdAt:new Date().toISOString()};await vaultPut('account:'+name,user,password);saveAccounts([...accounts(),name]);activate(user);return true}catch(e:any){setError(e.message||'Не удалось создать локальный профиль');return false}finally{setLoading(false)}}
 async function login(username:string,password:string){setLoading(true);setError(null);try{const name=username.trim().toLowerCase();if(!vaultHas('account:'+name))throw Error('Локальный профиль не найден на этом устройстве');const user=await vaultGet<AuthUser>('account:'+name,password);if(!user)throw Error('Неверный пароль');activate(user);return true}catch{setError('Не удалось открыть профиль. Проверьте имя пользователя и пароль.');return false}finally{setLoading(false)}}
 async function loginAsGuest(){const id=crypto.randomUUID();const u:any={id,username:'guest_'+id.slice(0,8),displayName:'Гость',isGuest:true,createdAt:new Date().toISOString()};activate(u);return true}
 function logout(){localStorage.removeItem(SESSION_KEY);setUser(null);setError(null)}
 return {currentUser,isLoading,sessionVerified,error,login,register,loginAsGuest,logout,clearError:()=>setError(null),setCurrentUser:(u:AuthUser)=>activate(u)};
}
export function useAuth(){const c=useContext(AuthContext);if(!c)throw new Error('useAuth must be used within AuthContext');return c}
