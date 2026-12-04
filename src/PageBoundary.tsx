import {Component,type ErrorInfo,type ReactNode} from 'react';
export class PageBoundary extends Component<{children:ReactNode},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true}}
 componentDidCatch(error:Error,_info:ErrorInfo){console.error('Frost page could not load:',error)}
 render(){return this.state.failed?<section className="page-error" role="alert"><h1>This page couldn’t load</h1><p>Your connection or a saved setting may have interrupted the page. Reload to try again.</p><button type="button" onClick={()=>location.reload()}>Reload this page</button><a href="/">Return home</a></section>:this.props.children}
}
