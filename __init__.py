WEB_DIRECTORY = "./js"
NODE_CLASS_MAPPINGS = {}
__all__ = ['WEB_DIRECTORY', 'NODE_CLASS_MAPPINGS', 'comfy_entrypoint']

try:
    from comfy_api.latest import ComfyExtension

    class LucianoToolsExtension(ComfyExtension):
        async def get_node_list(self):
            return []

    async def comfy_entrypoint() -> LucianoToolsExtension:
        return LucianoToolsExtension()
except ImportError:
    async def comfy_entrypoint():
        return None