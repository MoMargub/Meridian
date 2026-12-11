from slowapi import Limiter
from slowapi.util import get_remote_address

# shared across the app; tests reset it between runs via limiter.reset()
limiter = Limiter(key_func=get_remote_address)
