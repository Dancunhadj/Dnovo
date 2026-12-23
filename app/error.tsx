"use client";
export default function ErrorPage({reset}:{reset:()=>void}) {
 return <div className="wrap page"><h1>Algo interrompeu a página.</h1><p>Você pode tentar carregar novamente.</p><button className="button primary" onClick={reset}>Tentar novamente</button></div>;
}
