library ieee;
use ieee.std_logic_1164.all;
entity gate_demo is
    port (a, b : in std_logic;
          bus_in : in std_logic_vector(3 downto 0);
          clk, reset : in std_logic;
          and_out : out std_logic;
          bus_out : out std_logic_vector(3 downto 0);
          q : out std_logic);
end entity;
architecture rtl of gate_demo is
begin
    and_out <= a and b;
    bus_out <= not bus_in;
    process(clk)
    begin
        if rising_edge(clk) then
            if reset = '1' then
                q <= '0';
            else
                q <= a;
            end if;
        end if;
    end process;
end architecture;
