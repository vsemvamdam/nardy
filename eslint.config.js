import js from '@eslint/js'
import globals from 'globals'
export default [
 {files:['**/*.js'], languageOptions:{ecmaVersion:'latest',sourceType:'module',globals:{...globals.browser,...globals.node,...globals.worker}},rules:{
 ...js.configs.recommended.rules,'no-unused-vars':['error',{ignoreRestSiblings:true,args:'none',caughtErrors:'none',varsIgnorePattern:'^_'}],'no-control-regex':'off','no-empty':['error',{allowEmptyCatch:true}]
 }}
]
