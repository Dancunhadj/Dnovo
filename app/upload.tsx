"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
export function Upload() {
  const [previews,setPreviews]=useState<{url:string;name:string}[]>([]);
  useEffect(()=>()=>previews.forEach(photo=>URL.revokeObjectURL(photo.url)),[previews]);
  return <div className="span-2"><label>Fotografias<input name="photos" type="file" multiple accept="image/jpeg,image/png,image/webp" required onChange={event=>{
    setPreviews(Array.from(event.target.files??[]).slice(0,6).map(file=>({url:URL.createObjectURL(file),name:file.name})));
  }}/></label><p className="muted">Até 6 fotos, com no máximo 2 MB cada.</p>
    <div className="preview-grid">{previews.map(photo=><Image key={photo.url} src={photo.url} width={80} height={80} alt={photo.name} unoptimized/>)}</div>
  </div>;
}
