import { useEffect, useState } from 'react';
import TarjetaSemanaEvaluaciones from '../../components/horarios/TarjetaSemanaEvaluaciones';
import { obtenerSemanaDocente } from '../../services/semanaEvaluaciones';

// Semana de evaluaciones para los docentes. Si no se puede consultar, el resto de la pantalla sigue disponible.
export default function SemanaEvaluacionesDocente() {
  const [semana, setSemana] = useState(null);

  useEffect(() => {
    let vigente = true;
    obtenerSemanaDocente().then((s) => { if (vigente) setSemana(s); }).catch(() => {});
    return () => { vigente = false; };
  }, []);

  return <TarjetaSemanaEvaluaciones semana={semana} />;
}
