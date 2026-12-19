import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  {children: React.ReactNode},
  ErrorBoundaryState
> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = {hasError: false, message: ''};
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Error inesperado al cargar la interfaz.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Libra UI Error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full bg-[#F8FAFC] flex flex-col items-center justify-center p-6 text-center">
          <img
            src="/libralogo.png"
            alt="Libra Asistencia Víal"
            className="h-20 w-auto object-contain mb-6"
          />
          <h1 className="text-lg font-bold text-black">
            No se pudo cargar la vista actual
          </h1>
          <p className="mt-2 text-sm text-slate-600 max-w-md">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 min-h-[44px] px-6 rounded-xl bg-[#004B9A] text-white text-sm font-bold hover:bg-[#003b7a] cursor-pointer"
          >
            Recargar aplicación
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
