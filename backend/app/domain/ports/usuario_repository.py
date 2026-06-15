from abc import ABC, abstractmethod

from app.domain.entities.usuario import Usuario


class UsuarioRepository(ABC):
    @abstractmethod
    async def criar(self, usuario: Usuario) -> Usuario: ...

    @abstractmethod
    async def buscar_por_email(self, email: str) -> Usuario | None: ...

    @abstractmethod
    async def buscar_por_id(self, usuario_id: str) -> Usuario | None: ...

    @abstractmethod
    async def atualizar(self, usuario: Usuario) -> Usuario: ...
