export default function KageLoader({label='Sedang memuat anime'}:{label?:string}) {
    return <div className="kg-loader" role="status" aria-live="polite">
        <img width="82" height="82" alt="" src="/cid.webp"/>
        <strong>{label}</strong>
        <span aria-hidden="true"><i/></span>
    </div>
}
