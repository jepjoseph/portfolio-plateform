import {useEffect,useRef,useState} from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
export default function MarkdownDocumentViewer({url,name,onClose}) {
  const ref=useRef(null);
  const [state,setState]=useState({loading:true,text:"",error:false});
  useEffect(()=>{ref.current?.showModal();},[]);
  useEffect(()=>{
    const controller=new AbortController();
    (async()=>{
      const response=await fetch(url,{credentials:"include",signal:controller.signal,cache:"no-store"});
      if(!response.ok) throw Error("Unavailable");
      const reader=response.body.getReader(); const decoder=new TextDecoder(); let text="",size=0;
      try {while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2*1024*1024)throw Error("Too large");text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}finally{await reader.cancel().catch(()=>{});}
      if(!controller.signal.aborted)setState({loading:false,text,error:false});
    })().catch(()=>{if(!controller.signal.aborted)setState({loading:false,text:"",error:true});});
    return ()=>controller.abort();
  },[url]);
  return <dialog ref={ref} className="ppd-markdown-dialog" onCancel={onClose} aria-label={name}><header className="ppd-toolbar"><strong>{name}</strong><button className="ppd-button" onClick={onClose}>Close</button></header><div className="ppd-markdown-body">{state.loading ? "Loading document..." : state.error ? "Document unavailable or exceeds the 2 MB preview limit." : <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml components={{img:({alt})=><span>{alt || "Image omitted"}</span>,a:({href,children})=>/^https?:\/\//i.test(href || "") ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> : <span>{children}</span>}}>{state.text}</ReactMarkdown>}</div></dialog>;
}
