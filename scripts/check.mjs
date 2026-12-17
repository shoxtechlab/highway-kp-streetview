import {readdir} from "node:fs/promises";
import {spawnSync} from "node:child_process";
for(const dir of ["src","extension","userscript"]){
  for(const name of await readdir(dir))if(name.endsWith(".js")){
    const result=spawnSync(process.execPath,["--check",`${dir}/${name}`],{stdio:"inherit"});
    if(result.status)process.exit(result.status);
  }
}
const result=spawnSync(process.execPath,["--check","highway-kp-streetview.user.js"],{stdio:"inherit"});process.exit(result.status||0);
