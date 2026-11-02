import { useEffect, useState } from 'react';

/**
 * Enrutado mínimo basado en el hash (#/ruta/param) para que funcionen los botones
 * atrás/adelante del navegador y los enlaces directos sin añadir dependencias.
 */
const parse = () => {
  const path = window.location.hash.replace(/^#/, '') || '/';
  const [name = '', ...params] = path.split('/').filter(Boolean).map(decodeURIComponent);
  return { name: name || 'home', params };
};

export const navigate = (path) => {
  window.location.hash = path;
};

export const useHashRoute = () => {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const onChange = () => {
      setRoute(parse());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
};
