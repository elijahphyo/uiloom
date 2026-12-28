import path from 'node:path';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';

// Optional: use the project's own Tailwind v4/PostCSS installation, never UILoom's.
export function tailwindPlugin(root,resolutionRoot,dependencies){
  const require=createRequire(path.join(resolutionRoot,'package.json'));
  let processor;
  return {name:'uiloom-tailwind',setup(build){
    build.onLoad({filter:/\.css$/i},async args=>{
      const css=await readFile(args.path,'utf8');
      // Plain and precompiled CSS follow esbuild's normal path.
      if(!/@import\s+['"]tailwindcss(?:\/[^'"]*)?['"]|@(?:apply|reference|tailwind|theme|source|utility)\b/.test(css))return;
      if(/@tailwind\s+(?:base|components|utilities)\s*;/.test(css))throw new Error('UILoom optional Tailwind compilation uses v4. For Tailwind v3, import your precompiled CSS.');
      if(!processor){
        try{
          const postcss=require('postcss'),tailwind=require('@tailwindcss/postcss');
          // Explicitly select the project-owned compiler and avoid scanning UILoom's installation.
          processor=postcss([tailwind({base:resolutionRoot,optimize:false})]);
        }catch(error){throw new Error('Tailwind preview requires project-local tailwindcss v4, @tailwindcss/postcss and postcss. Install them in the design project or import compiled CSS. '+error.message);}
      }
      // .uiloom may be hidden or gitignored. Register its source explicitly.
      const source=path.relative(path.dirname(args.path),root).replaceAll('\\','/')||'.';
      const entry=/@import\s+['"]tailwindcss(?:\/[^'"]*)?['"]/.test(css);
      // CSS imports initially resolve from the stylesheet, while a monorepo may
      // install them only in the explicitly selected application's node_modules.
      const imports=resolutionRoot===root?css:css.replace(/@import\s+(['"])([^'"]+)\1/g,(match,quote,specifier)=>{
        if(specifier.startsWith('.')||specifier.startsWith('/')||specifier.includes(':'))return match;
        try{
          const resolved=require.resolve(specifier==='tailwindcss'?'tailwindcss/index.css':specifier);
          if(!resolved.endsWith('.css'))return match;
          const relative=path.relative(path.dirname(args.path),resolved);
          const location=(path.isAbsolute(relative)||relative.startsWith('..')?relative:'./'+relative).replaceAll('\\','/');
          return '@import '+JSON.stringify(location);
        }catch{return match}
      });
      const content=entry?imports+'\n@source '+JSON.stringify(source)+';\n':imports;
      const result=await processor.process(content,{from:args.path,map:false});
      for(const message of result.messages)if(message.type==='dependency'&&typeof message.file==='string')dependencies.add(path.resolve(message.file));
      return {contents:result.css,loader:args.path.endsWith('.module.css')?'local-css':'css',resolveDir:path.dirname(args.path)};
    });
  }};
}
