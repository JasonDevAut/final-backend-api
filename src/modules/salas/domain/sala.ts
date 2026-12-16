export interface Sala {
  id: number;
  nombre: string;
  capacidad: number;
  ubicacion: string;
  activa: boolean;
}

export interface NuevaSala {
  nombre: string;
  capacidad: number;
  ubicacion: string;
}

export interface CambiosSala {
  nombre?: string;
  capacidad?: number;
  ubicacion?: string;
}

/** Intervalo ocupado en hora local del coworking, 'YYYY-MM-DDTHH:mm:ss'. */
export interface IntervaloOcupado {
  inicio: string;
  fin: string;
}
