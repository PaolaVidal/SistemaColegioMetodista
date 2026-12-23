import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen } from 'lucide-react';
import LogoColegio from '../../components/ui/LogoColegio';

// Pantalla de bienvenida que se muestra antes de iniciar sesión.
// La foto de los estudiantes va de fondo, teñida con los tonos vino del sistema.
export default function Bienvenida() {
  return (
    <main className="relative isolate flex min-h-full flex-col overflow-x-hidden bg-base">
      {/* Fondo: foto + capas de color */}
      <div className="fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
        <img
          src="/fondo-bienvenida.jpg"
          alt=""
          className="bienvenida-fondo h-full w-full object-cover object-[60%_45%]"
          style={{ filter: 'grayscale(45%) sepia(25%) contrast(1.05) brightness(0.9)' }}
        />
        <div className="absolute inset-0 bg-[#6b2a3c]/35 mix-blend-multiply" />
        <div
          className="absolute inset-0 hidden lg:block"
          style={{
            background: 'linear-gradient(90deg, #2a151b 0%, #2a151bed 30%, #2a151bb8 50%, #2a151b59 74%, #2a151b26 100%)',
          }}
        />
        <div
          className="absolute inset-0 lg:hidden"
          style={{ background: 'linear-gradient(180deg, #2a151b8c 0%, #2a151bb8 40%, #2a151be0 75%, #2a151bf5 100%)' }}
        />
        <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#2e171e]/80 to-transparent" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_15%_25%,#c2416b38,transparent_55%)]" />
      </div>

      {/* Contenido */}
      <section className="flex flex-1 items-center px-6 py-10 sm:px-10 lg:pr-16 lg:pl-32 xl:pl-48">
        <div className="bienvenida-entrada w-full max-w-2xl text-center lg:text-left">
          <div className="mb-7 flex justify-center lg:justify-start">
            <div className="relative">
              <div className="absolute -inset-3 rounded-full bg-brand/25 blur-2xl" />
              <LogoColegio tamano={160} className="relative h-32 w-32 bg-white shadow-2xl ring-4 ring-white/20 sm:h-40 sm:w-40" />
            </div>
          </div>

          <p className="flex items-center justify-center gap-3 font-display text-sm font-semibold tracking-[0.32em] text-brand-soft
            uppercase lg:justify-start"
          >
            <span className="hidden h-px w-10 bg-brand-soft/70 lg:block" />
            Bienvenidos al
          </p>
          <h1 className="mt-3 font-display text-4xl leading-[1.05] font-bold text-white sm:text-5xl lg:text-6xl">
            Colegio Metodista
            <span className="block text-[#E8C9A0]">Ahuachapaneco</span>
          </h1>
          <p className="mt-5 font-display text-sm font-medium tracking-[0.28em] text-gray-300 uppercase sm:text-[1rem]">
            Formar · Amar · Obedecer
          </p>

          <figure className="mt-8 border-l-[3px] border-brand-soft/80 bg-gradient-to-r from-white/[0.08] to-transparent py-5 pr-5 pl-7
            text-left backdrop-blur-[2px]"
          >
            <BookOpen size={20} className="mb-3 text-brand-soft" aria-hidden="true" />
            <blockquote className="font-serif text-xl leading-relaxed text-gray-50 italic sm:text-2xl">
              <p>
                “Instruye al niño en su camino
                <br />
                y aun cuando fuere viejo,
                <br />
                no se apartará de él”
              </p>
            </blockquote>
            <figcaption className="mt-4 font-display text-sm font-semibold tracking-wider text-brand-soft uppercase">
              Proverbios 22:6
            </figcaption>
          </figure>

          <div className="mt-9 flex flex-col items-center gap-5 sm:flex-row lg:items-center">
            <Link
              to="/login"
              className="group flex items-center gap-2 rounded-xl border border-white/25 bg-white/[0.09] px-8 py-4 font-display text-[1rem]
                font-semibold text-white shadow-lg shadow-black/20 backdrop-blur-md transition-colors hover:border-brand-soft/60
                hover:bg-white/[0.12] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-soft"
            >
              Ingresar al sistema
              <ArrowRight size={18} className="transition-transform group-hover:translate-x-0.5" />
            </Link>
            <p className="max-w-64 text-sm leading-snug text-gray-400 sm:text-left">
              Portal para administración, docentes, estudiantes y familias.
            </p>
          </div>
        </div>
      </section>

      <footer className="px-6 pb-6 text-center text-xs text-gray-500 sm:px-10 lg:pl-32 lg:text-left xl:pl-48">
        Sistema de gestión académica y administrativa
      </footer>
    </main>
  );
}
