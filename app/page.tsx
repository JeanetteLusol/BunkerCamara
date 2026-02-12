import FaceCam from "./components/FaceCam";

export default function Page() {
  return (
    <main className="min-h-screen p-6 md:p-8">
      <section className="blood-frame mx-auto mb-6 w-full max-w-4xl rounded-2xl border border-emerald-200/30 bg-black p-5 text-emerald-100 md:p-6">
        <h1 className="rye-regular text-2xl tracking-wide md:text-3xl">
          El Bunker de Supervivencia (Post-apocaliptico)
        </h1>
      
       
      </section>
      <div className="blood-frame mx-auto w-full max-w-4xl rounded-2xl border border-white/20 bg-black/75 p-4 backdrop-blur-sm md:p-6">
        <FaceCam />
      </div>
    </main>
  );
}
