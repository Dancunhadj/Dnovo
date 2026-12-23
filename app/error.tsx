"use client";
export default function ErrorPage({reset}:{reset:()=>void}) {
 return <div className="wrap page"><div className="page-title"><h1>Algo interrompeu a página.</h1><p>Você pode tentar carregar novamente.</p></div><button className="button primary" onClick={reset}>Tentar novamente</button></div>;
}
